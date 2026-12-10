import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  removeForumPost,
  removeForumReply,
} from '../forum/remove-forum-content';
import { ReportType } from './admin-reports.dto';
import type {
  ListReportsDto,
  ListAppealsDto,
  ModerationNoticeKey,
  ReviewAppealDto,
  ReviewReportDto,
} from './admin-reports.dto';

const pageSize = 20;
const noticeVersion = 'CASE WHEN appeal_reviewed_at IS NULL THEN 1 ELSE 2 END';
const appealProjection = `CASE WHEN appeal_status IS NOT NULL THEN jsonb_build_object(
  'status', appeal_status, 'reason', appeal_reason, 'submittedAt', appeal_submitted_at,
  'response', appeal_response, 'reviewedAt', appeal_reviewed_at) END`;

export interface Appeal {
  status: 'pending' | 'upheld' | 'overturned';
  reason: string;
  submittedAt: string;
  response: string | null;
  reviewedAt: string | null;
}

@Injectable()
export class AdminReportsService {
  constructor(private readonly db: DataSource) {}

  private get schema() {
    return this.db.driver.escape(
      (this.db.options as { schema?: string }).schema ?? 'public',
    );
  }

  private async lockReviewer(manager: EntityManager, reviewerId: string) {
    const [reviewer] = await manager.query<{ username: string }[]>(
      `SELECT username FROM ${this.schema}.users WHERE id = $1 AND is_admin FOR SHARE`,
      [reviewerId],
    );
    if (!reviewer) throw new ForbiddenException();
    return reviewer;
  }

  async list({ status, type, page }: ListReportsDto) {
    // Both the count and the paginated rows come from the same database snapshot.
    const [result] = await this.db.query<{ items: unknown[]; total: number }[]>(
      `
      WITH filtered AS NOT MATERIALIZED (
        SELECT * FROM ${this.schema}.moderation_reports
        WHERE status = $1 AND ($2::text IS NULL OR type = $2)
      ), page_rows AS (
        SELECT id, type, status, created_at AS "createdAt", reason, custom_reason AS "customReason", details,
          reporter_username AS "reporterUsername", target_id AS "targetId", target_name AS "targetName",
          content, post_id AS "postId", post_title AS "postTitle", parent_content AS "parentContent",
          reviewed_at AS "reviewedAt", reviewer_username AS "reviewerUsername", review_note AS "reviewNote",
          action, recipient_message AS message, appeal_status AS "appealStatus",
          (status = 'pending' AND EXISTS (SELECT 1 FROM ${this.schema}.users WHERE id = f.target_user_id)) AS "canWarn",
          (status = 'pending' AND CASE type
            WHEN 'post' THEN EXISTS (SELECT 1 FROM ${this.schema}.forum_posts WHERE id = f.target_id AND author_id = f.target_user_id)
            WHEN 'reply' THEN EXISTS (SELECT 1 FROM ${this.schema}.forum_comments WHERE id = f.target_id AND author_id = f.target_user_id AND deleted_at IS NULL)
            ELSE false END) AS "canRemove"
        FROM filtered f ORDER BY created_at DESC, type, id LIMIT $3 OFFSET $4
      )
      SELECT (SELECT count(*)::integer FROM filtered) AS total,
        COALESCE((SELECT json_agg(page_rows ORDER BY "createdAt" DESC, type, id) FROM page_rows), '[]') AS items
    `,
      [status, type ?? null, pageSize, (page - 1) * pageSize],
    );
    return { ...result, page, pageSize };
  }

  async notices(userId: string) {
    const items: unknown[] = await this.db.query(
      `SELECT id, type, action, recipient_message AS message, post_title AS "postTitle",
        reviewed_at AS "createdAt", recipient_read_at AS "readAt", ${noticeVersion} AS version,
        ${appealProjection} AS appeal
        FROM ${this.schema}.moderation_reports
        WHERE target_user_id = $1 AND recipient_message IS NOT NULL
        ORDER BY COALESCE(appeal_reviewed_at, reviewed_at) DESC, type, id`,
      [userId],
    );
    return { items };
  }

  async markNoticesRead(userId: string, notices: ModerationNoticeKey[]) {
    await this.db.query(
      `UPDATE ${this.schema}.moderation_reports AS report SET recipient_read_at = now()
        FROM jsonb_to_recordset($2::jsonb) AS shown(id uuid, type text, version integer)
        WHERE report.target_user_id = $1 AND report.recipient_message IS NOT NULL
          AND report.recipient_read_at IS NULL AND report.id = shown.id AND report.type = shown.type
          AND COALESCE(shown.version, 1) = ${noticeVersion}`,
      [userId, JSON.stringify(notices)],
    );
  }

  async submitAppeal(
    userId: string,
    type: ReportType,
    id: string,
    reason: string,
  ) {
    return this.db.transaction(async (manager) => {
      const reports = `${this.schema}.moderation_reports`;
      const [notice] = await manager.query<
        { appeal_status: Appeal['status'] | null }[]
      >(
        `SELECT appeal_status FROM ${reports}
          WHERE type = $1 AND id = $2 AND target_user_id = $3
            AND recipient_message IS NOT NULL AND action IN ('warn', 'remove') FOR UPDATE`,
        [type, id, userId],
      );
      if (!notice) throw new NotFoundException('Account notice not found.');
      if (notice.appeal_status)
        throw new ConflictException(
          'An appeal already exists for this notice.',
        );
      // TypeORM returns [rows, count] for UPDATE. Select from the updated row for a uniform response.
      const [row] = await manager.query<{ appeal: Appeal }[]>(
        `WITH updated AS (UPDATE ${reports} SET appeal_status = 'pending', appeal_reason = $3, appeal_submitted_at = now()
          WHERE type = $1 AND id = $2 RETURNING ${appealProjection} AS appeal)
          SELECT appeal FROM updated`,
        [type, id, reason.trim()],
      );
      return row.appeal;
    });
  }

  async listAppeals(reviewerId: string, { status, page }: ListAppealsDto) {
    const pending = status === 'pending';
    const filter = pending
      ? "appeal_status = 'pending'"
      : 'appeal_reviewed_at IS NOT NULL';
    const order = pending
      ? 'appeal_submitted_at ASC'
      : 'appeal_reviewed_at DESC';
    const [result] = await this.db.query<{ items: unknown[]; total: number }[]>(
      `WITH filtered AS NOT MATERIALIZED (
        SELECT * FROM ${this.schema}.moderation_reports WHERE ${filter}
      ), page_rows AS (
        SELECT id, type, target_name AS "targetName", post_title AS "postTitle", action,
          recipient_message AS message, content, parent_content AS "parentContent", reason, custom_reason AS "customReason",
          details, review_note AS "reviewNote", reviewer_username AS "reviewerUsername",
          appeal_reviewer_username AS "appealReviewerUsername", ${appealProjection} AS appeal,
          (appeal_status = 'pending' AND target_user_id <> $1) AS "canReview",
          row_number() OVER (ORDER BY ${order}, type, id) AS position
        FROM filtered ORDER BY ${order}, type, id LIMIT $2 OFFSET $3
      )
      SELECT (SELECT count(*)::integer FROM filtered) AS total,
        COALESCE((SELECT jsonb_agg(to_jsonb(page_rows) - 'position' ORDER BY position) FROM page_rows), '[]') AS items`,
      [reviewerId, pageSize, (page - 1) * pageSize],
    );
    return { ...result, page, pageSize };
  }

  async reviewAppeal(
    reviewerId: string,
    type: ReportType,
    id: string,
    decision: ReviewAppealDto,
  ) {
    return this.db.transaction(async (manager) => {
      const reviewer = await this.lockReviewer(manager, reviewerId);
      const reports = `${this.schema}.moderation_reports`;
      const [appeal] = await manager.query<
        { status: Appeal['status']; recipient: string }[]
      >(
        `SELECT appeal_status AS status, target_user_id AS recipient FROM ${reports}
          WHERE type = $1 AND id = $2 AND appeal_status IS NOT NULL FOR UPDATE`,
        [type, id],
      );
      if (!appeal) throw new NotFoundException('Appeal not found.');
      if (appeal.recipient === reviewerId)
        throw new ConflictException(
          'Another administrator must review your appeal.',
        );
      if (appeal.status !== 'pending')
        throw new ConflictException('This appeal has already been reviewed.');
      const [row] = await manager.query<{ appeal: Appeal }[]>(
        `WITH updated AS (UPDATE ${reports} SET appeal_status = $3, appeal_response = $4, appeal_reviewed_at = now(),
          appeal_reviewer_id = $5, appeal_reviewer_username = $6, recipient_read_at = NULL
          WHERE type = $1 AND id = $2 RETURNING ${appealProjection} AS appeal)
          SELECT appeal FROM updated`,
        [
          type,
          id,
          decision.status,
          decision.response.trim(),
          reviewerId,
          reviewer.username,
        ],
      );
      return row.appeal;
    });
  }

  async review(
    type: ReportType,
    id: string,
    reviewerId: string,
    decision: ReviewReportDto,
  ) {
    const schema = this.schema;
    const { action } = decision;
    if (action === 'remove' && type === ReportType.User)
      throw new BadRequestException(
        'Content removal applies only to posts and replies.',
      );
    if (action === 'dismiss' && decision.message !== undefined)
      throw new BadRequestException('Dismissed reports do not send a notice.');

    return this.db.transaction(async (manager) => {
      const reviewer = await this.lockReviewer(manager, reviewerId);
      const [report] = await manager.query<
        {
          status: string;
          targetId: string;
          userId: string | null;
          postId: string | null;
        }[]
      >(
        `SELECT status, target_id AS "targetId", target_user_id AS "userId", post_id AS "postId"
          FROM ${schema}.moderation_reports WHERE type = $1 AND id = $2 FOR UPDATE`,
        [type, id],
      );
      if (!report) throw new NotFoundException('Report not found');
      if (report.status !== 'pending')
        throw new ConflictException('This report has already been reviewed.');
      if (action !== 'dismiss') {
        const [recipient] = await manager.query<{ id: string }[]>(
          `SELECT id FROM ${schema}.users WHERE id = $1 FOR KEY SHARE`,
          [report.userId],
        );
        if (!recipient)
          throw new ConflictException('The reported account is unavailable.');
        if (action === 'remove') {
          try {
            if (type === ReportType.Post) {
              await removeForumPost(manager, report.targetId, recipient.id);
            } else if (report.postId) {
              await removeForumReply(
                manager,
                report.postId,
                report.targetId,
                recipient.id,
              );
            } else {
              throw new NotFoundException();
            }
          } catch (error) {
            if (error instanceof NotFoundException)
              throw new ConflictException(
                'The reported content has already been removed.',
              );
            throw error;
          }
        }
      }
      const status = action === 'dismiss' ? 'dismissed' : 'resolved';
      await manager.query(
        `UPDATE ${schema}.moderation_reports SET status = $3, action = $4, review_note = $5,
          recipient_message = $6, reviewer_id = $7, reviewer_username = $8, reviewed_at = now()
          WHERE type = $1 AND id = $2`,
        [
          type,
          id,
          status,
          action,
          decision.note.trim(),
          decision.message?.trim() ?? null,
          reviewerId,
          reviewer.username,
        ],
      );
      return { id, type, status, action };
    });
  }
}
