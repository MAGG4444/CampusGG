require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { resolve } = require('node:path');
const { DataSource } = require('typeorm');
const { Test } = require('@nestjs/testing');
const { ValidationPipe } = require('@nestjs/common');
const { JwtModule, JwtService } = require('@nestjs/jwt');
const { getRepositoryToken } = require('@nestjs/typeorm');
const { User } = require('../dist/users/user.entity');
const { UsersController } = require('../dist/users/users.controller');
const { UsersService } = require('../dist/users/users.service');
const { Connection } = require('../dist/connections/connection.entity');
const { ConnectionsController } = require('../dist/connections/connections.controller');
const { ConnectionsService, connectionPairKey } = require('../dist/connections/connections.service');
const { SteamService } = require('../dist/steam/steam.service');
const { ForumPost } = require('../dist/forum/forum-post.entity');
const { ForumPostLike } = require('../dist/forum/forum-post-like.entity');
const { ForumComment } = require('../dist/forum/forum-comment.entity');
const { ForumCommentLike } = require('../dist/forum/forum-comment-like.entity');
const { ForumMedia } = require('../dist/forum/forum-media.entity');
const { ForumReport } = require('../dist/forum/forum-report.entity');
const { ForumReportsController } = require('../dist/forum/forum-reports.controller');
const { AdminReportsController } = require('../dist/moderation/admin-reports.controller');
const { AdminAppealsController } = require('../dist/moderation/admin-appeals.controller');
const { AdminReportsService } = require('../dist/moderation/admin-reports.service');
const { redactDeletedAccountModeration } = require('../dist/moderation/redact-deleted-account');
const { ModerationNoticesController } = require('../dist/moderation/moderation-notices.controller');
const { AddPlayerFeedback1792368017000 } = require('../dist/database/migrations/1792368017000-add-player-feedback');
const { AddReportModeration1792368027000 } = require('../dist/database/migrations/add-report-moderation');
const { AddModerationActions1792368028000 } = require('../dist/database/migrations/add-moderation-actions');
const { AddModerationNoticeReadAt1792368029000 } = require('../dist/database/migrations/add-moderation-notice-read-at');
const { AddModerationAppeals1792368030000 } = require('../dist/database/migrations/add-moderation-appeals');

test('moderators can review reports while authorized and recipients can read their own notices across sessions', async t => {
  const url = process.env.DATABASE_URL;
  assert.ok(url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname), 'A local DATABASE_URL is required');
  const schema = 'test_moderation_' + randomUUID().replaceAll('-', '');
  const entities = [User, Connection, ForumPost, ForumPostLike, ForumComment, ForumCommentLike, ForumMedia, ForumReport];
  const db = new DataSource({ type: 'postgres', url, schema, entities });
  await db.initialize();
  let app;
  t.after(async () => {
    try {
      if (app) await app.close();
      await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      await db.destroy();
    }
  });
  await db.query(`CREATE SCHEMA "${schema}"`);
  await db.synchronize();
  const migrate = migration => db.transaction(manager => migration.up(manager.queryRunner));
  await migrate(new AddPlayerFeedback1792368017000());

  const users = db.getRepository(User);
  const [reviewer, reporter, target] = await users.save(['reviewer', 'reporter', 'target'].map(username => ({
    username, displayName: username, email: username + '@example.edu', eduVerified: true,
  })));
  await db.getRepository(Connection).save({ requesterId: reporter.id, recipientId: target.id,
    pairKey: connectionPairKey(reporter.id, target.id), status: 'accepted' });
  const media = db.getRepository(ForumMedia);
  const [exclusive, shared] = await media.save([1, 2].map(byte => ({
    ownerId: target.id, kind: 'image', mimeType: 'image/png', bytes: Buffer.from([byte]), byteSize: 1, retained: true,
  })));
  const posts = db.getRepository(ForumPost);
  const post = await posts.save({ author: target, title: 'Reported post', content: 'Post at submission',
    media: [exclusive, shared].map(({ id, kind }) => ({ id, kind })) });
  await posts.save({ author: target, title: 'Unreported post', content: 'Other content',
    media: [{ id: shared.id, kind: shared.kind }] });
  const comments = db.getRepository(ForumComment);
  const parent = await comments.save({ author: reporter, post, content: 'Parent reply' });
  const reply = await comments.save({ author: target, post, parentReplyId: parent.id, content: 'Reported reply' });
  const child = await comments.save({ author: reporter, post, parentReplyId: reply.id, content: 'Other player response' });
  const module = await Test.createTestingModule({
    imports: [JwtModule.register({ secret: randomUUID() })],
    controllers: [UsersController, ConnectionsController, ForumReportsController, AdminReportsController, ModerationNoticesController, AdminAppealsController],
    providers: [UsersService, ConnectionsService, AdminReportsService,
      { provide: DataSource, useValue: db }, { provide: SteamService, useValue: {} },
      ...entities.map(entity => ({ provide: getRepositoryToken(entity), useValue: db.getRepository(entity) }))],
  }).compile();
  app = module.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const jwt = module.get(JwtService);
  const reviewerToken = jwt.sign({ sub: reviewer.id });
  const reporterToken = jwt.sign({ sub: reporter.id });
  const targetToken = jwt.sign({ sub: target.id });
  const api = (path, token, method = 'GET', body) => fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
  const setRole = (action, userId = reviewer.id) => promisify(execFile)(process.execPath, [
    resolve(__dirname, '../scripts/admin-role.cjs'), action, userId,
  ], { env: { ...process.env, DATABASE_URL: url, DATABASE_SCHEMA: schema } });
  const report = async (path, reason) => {
    assert.equal((await api(path, reporterToken, 'POST', { reason, details: 'Submitted details' })).status, 201);
  };
  await report('/connections/' + target.id + '/report', 'spam');
  await migrate(new AddReportModeration1792368027000());
  await report('/forum/posts/' + post.id + '/report', 'harassment');
  await report('/connections/' + target.id + '/report', 'harassment');
  await db.query(`UPDATE "${schema}".moderation_reports
    SET status = 'resolved', reviewed_at = now(), reviewer_id = $1, reviewer_username = $2,
      review_note = 'Reviewed before enforcement actions were available.'
    WHERE type = 'user' AND reason = 'harassment'`, [reviewer.id, reviewer.username]);
  await migrate(new AddModerationActions1792368028000());
  await migrate(new AddModerationNoticeReadAt1792368029000());
  await migrate(new AddModerationAppeals1792368030000());
  await report(`/forum/posts/${post.id}/comments/${reply.id}/report`, 'hate');
  await report('/connections/' + target.id + '/report', 'inappropriate');

  const queue = '/admin/reports';
  assert.equal((await api(queue)).status, 401);
  assert.equal((await api(queue, reviewerToken)).status, 403);
  const me = async () => (await api('/users/me', reviewerToken)).json();
  assert.equal((await me()).isAdmin, false);
  await setRole('grant');
  assert.equal((await me()).isAdmin, true);
  assert.equal(Object.hasOwn(await (await api('/users/' + reviewer.id, reporterToken)).json(), 'isAdmin'), false);

  const list = async query => {
    const response = await api(queue + query, reviewerToken);
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.equal((await list('')).total, 4);
  assert.equal((await list('?type=user')).total, 2);
  const [reportedReply] = (await list('?type=reply')).items;
  assert.equal(reportedReply.targetId, reply.id);
  assert.equal(reportedReply.postId, post.id);
  assert.equal(reportedReply.content, 'Reported reply');
  assert.equal(reportedReply.parentContent, 'Parent reply');
  const decisionPath = queue + '/reply/' + reportedReply.id;
  const decision = { action: 'remove', note: 'Reviewed the reply in context.', message: 'Your reply was removed for harassment.' };
  assert.equal((await api(decisionPath, reporterToken, 'PATCH', decision)).status, 403);
  assert.equal((await api(decisionPath, reviewerToken, 'PATCH', { ...decision, note: ' ' })).status, 400);
  assert.equal((await api(decisionPath, reviewerToken, 'PATCH', { ...decision, message: '' })).status, 400);
  assert.equal((await api(decisionPath, reviewerToken, 'PATCH', { status: 'resolved', note: 'Review complete.' })).status, 400);
  assert.equal(reportedReply.canRemove, true);
  const attempts = await Promise.all([1, 2].map(() => api(decisionPath, reviewerToken, 'PATCH', decision)));
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 409]);
  assert.equal((await list('')).total, 3);
  const tombstone = await comments.findOneByOrFail({ id: reply.id });
  assert.ok(tombstone.deletedAt);
  assert.equal(tombstone.content, '');
  assert.equal(await comments.existsBy({ id: child.id }), true);
  const [reviewed] = (await list('?type=reply&status=resolved')).items;
  assert.equal(reviewed.content, 'Reported reply');
  assert.equal(reviewed.reviewNote, decision.note);
  assert.equal(reviewed.reviewerUsername, reviewer.username);
  assert.equal(reviewed.action, 'remove');
  assert.ok(reviewed.reviewedAt);
  const [userReport, warnedReport] = (await list('?type=user')).items;
  assert.equal(warnedReport.canWarn, true);
  assert.equal(warnedReport.canRemove, false);
  assert.equal((await api(queue + '/user/' + warnedReport.id, reviewerToken, 'PATCH', decision)).status, 400);
  assert.equal((await api(queue + '/user/' + userReport.id, reviewerToken, 'PATCH', {
    action: 'dismiss', note: 'The profile does not support the complaint.',
  })).status, 200);
  assert.deepEqual((await list('?type=user&status=dismissed')).items.map(item => item.id), [userReport.id]);
  const warning = { action: 'warn', note: 'Internal explanation.', message: 'Please stop sending unsolicited invitations.' };
  assert.equal((await api(queue + '/user/' + warnedReport.id, reviewerToken, 'PATCH', warning)).status, 200);
  const userHistory = (await list('?type=user&status=resolved')).items;
  assert.equal(userHistory.find(item => item.id !== warnedReport.id).action, null);
  const noticesPath = '/users/me/moderation-notices';
  const notices = async token => {
    const result = await api(noticesPath, token);
    assert.equal(result.status, 200);
    return (await result.json()).items;
  };
  const markRead = (token, items) => api(noticesPath + '/read', token, 'PATCH', {
    notices: items.map(({ type, id, version }) => ({ type, id, version })),
  });
  const displayed = await notices(targetToken);
  assert.deepEqual(displayed.map(item => item.message), [warning.message, decision.message]);
  assert.ok(displayed.every(item => item.readAt === null));
  const [reportedPost] = (await list('?type=post')).items;
  const postDecision = queue + '/post/' + reportedPost.id;
  await report('/forum/posts/' + post.id + '/report', 'spam');
  const postRemoval = { ...decision, message: 'Your post was removed for harassment.' };
  assert.equal((await api(postDecision, reviewerToken, 'PATCH', postRemoval)).status, 200);
  assert.equal(await posts.existsBy({ id: post.id }), false);
  assert.equal(await comments.existsBy({ id: child.id }), false);
  assert.equal(await media.existsBy({ id: exclusive.id }), false);
  assert.equal(await media.existsBy({ id: shared.id }), true);
  assert.equal((await list('?type=post&status=resolved')).items[0].content, 'Post at submission');
  const [remainingReport] = (await list('?type=post')).items;
  const remainingPath = queue + '/post/' + remainingReport.id;
  assert.equal(remainingReport.canRemove, false);
  assert.equal((await api(remainingPath, reviewerToken, 'PATCH', postRemoval)).status, 409);
  assert.equal((await list('?type=post')).items[0].id, remainingReport.id);
  assert.equal((await api(remainingPath, reviewerToken, 'PATCH', {
    action: 'dismiss', note: 'The reported post was removed under the earlier report.',
  })).status, 200);
  assert.equal((await api(noticesPath)).status, 401);
  const received = await notices(targetToken);
  assert.deepEqual(received.map(item => item.message), [postRemoval.message, warning.message, decision.message]);
  for (const notice of received) {
    assert.deepEqual(Object.keys(notice).sort(), ['id', 'type', 'action', 'message', 'postTitle', 'createdAt', 'readAt', 'appeal', 'version'].sort());
  }
  assert.equal((await markRead(null, displayed)).status, 401);
  assert.equal((await markRead(targetToken, [{ id: 'invalid', type: 'reply' }])).status, 400);
  assert.equal((await markRead(reporterToken, displayed)).status, 204);
  assert.equal((await markRead(targetToken, [{ ...displayed[0], type: 'post' }])).status, 204);
  assert.ok((await notices(targetToken)).every(item => item.readAt === null));
  assert.equal((await markRead(targetToken, displayed)).status, 204);
  const secondSession = jwt.sign({ sub: target.id, jti: randomUUID() });
  const history = await notices(secondSession);
  assert.deepEqual(history.map(item => item.message), received.map(item => item.message));
  assert.equal(history[0].readAt, null, 'The notice received after the list was opened stays unread');
  assert.ok(history.slice(1).every(item => Number.isFinite(Date.parse(item.readAt))));
  assert.equal((await markRead(secondSession, displayed)).status, 204);
  assert.deepEqual(await notices(targetToken), history, 'Repeated reads preserve the original timestamp');
  assert.deepEqual(await notices(reporterToken), []);
  assert.deepEqual(await notices(reviewerToken), []);
  await t.test('players can appeal only their own notices and receive a private decision', async () => {
    const [removal, warningNotice] = received;
    const appealPath = notice => `${noticesPath}/${notice.type}/${notice.id}/appeal`;
    const reviewPath = notice => `/admin/appeals/${notice.type}/${notice.id}`;
    const reason = { reason: 'I would like the context of this decision to be reconsidered.' };
    assert.equal(warningNotice.appeal, null);
    assert.equal(warningNotice.version, 1);
    assert.equal((await api(appealPath(warningNotice), null, 'POST', reason)).status, 401);
    assert.equal((await api(appealPath(warningNotice), reporterToken, 'POST', reason)).status, 404);
    assert.equal((await api(appealPath(warningNotice), targetToken, 'POST', { reason: '  ' })).status, 400);
    const submissions = await Promise.all([1, 2].map(() => api(appealPath(warningNotice), targetToken, 'POST', reason)));
    assert.deepEqual(submissions.map(res => res.status).sort(), [201, 409]);
    assert.equal((await api(appealPath(removal), targetToken, 'POST', reason)).status, 201);
    const appealed = (await notices(targetToken)).find(item => item.id === warningNotice.id);
    assert.equal(appealed.appeal.status, 'pending');
    assert.equal(appealed.appeal.reason, reason.reason);
    assert.equal((await api('/admin/appeals', reporterToken)).status, 403);
    const queuePage = async (token, status) => {
      const result = await api('/admin/appeals?status=' + status, token);
      assert.equal(result.status, 200);
      return result.json();
    };
    const decision = { status: 'overturned', response: 'We reviewed the context and have withdrawn the warning.' };
    const pending = await queuePage(reviewerToken, 'pending');
    assert.equal(pending.total, 2);
    const pendingWarning = pending.items.find(item => item.id === warningNotice.id);
    assert.equal(pendingWarning.canReview, true);
    assert.equal(pendingWarning.reviewNote, warning.note);
    assert.equal((await api(reviewPath(warningNotice), reporterToken, 'PATCH', decision)).status, 403);
    await setRole('grant', target.id);
    assert.equal((await queuePage(targetToken, 'pending')).items.find(item => item.id === warningNotice.id).canReview, false);
    assert.equal((await api(reviewPath(warningNotice), targetToken, 'PATCH', decision)).status, 409);
    await setRole('revoke', target.id);
    assert.equal((await api(reviewPath(warningNotice), reviewerToken, 'PATCH', { ...decision, response: '  ' })).status, 400);
    const reviews = await Promise.all([1, 2].map(() => api(reviewPath(warningNotice), reviewerToken, 'PATCH', decision)));
    assert.deepEqual(reviews.map(res => res.status).sort(), [200, 409]);
    const response = await api(reviewPath(removal), reviewerToken, 'PATCH', {
      status: 'upheld', response: 'The removal was upheld after review.',
    });
    assert.equal(response.status, 200);
    assert.equal((await queuePage(reviewerToken, 'pending')).total, 0);
    assert.equal((await queuePage(reviewerToken, 'reviewed')).total, 2);
    assert.equal((await list('?status=resolved&type=user')).items.find(item => item.id === warningNotice.id).appealStatus, 'overturned');
    assert.equal((await markRead(secondSession, [warningNotice])).status, 204);
    const updated = (await notices(secondSession)).find(item => item.id === warningNotice.id);
    assert.equal(updated.readAt, null, 'Opening the old notice cannot acknowledge the new appeal response');
    assert.equal(updated.version, 2);
    assert.equal(updated.appeal.status, 'overturned');
    assert.equal(updated.appeal.response, decision.response);
    assert.deepEqual(Object.keys(updated.appeal).sort(), ['status', 'submittedAt', 'reviewedAt', 'response', 'reason'].sort());
    assert.equal((await markRead(secondSession, [updated])).status, 204);
    assert.ok((await notices(targetToken)).find(item => item.id === warningNotice.id).readAt);
    assert.equal((await api(appealPath(warningNotice), targetToken, 'POST', reason)).status, 409);
    assert.deepEqual(await notices(reporterToken), []);
  });
  await setRole('revoke');
  assert.equal((await me()).isAdmin, false);
  assert.equal((await api(queue, reviewerToken)).status, 403);
  assert.equal((await api('/admin/appeals', reviewerToken)).status, 403);
  assert.equal((await api(postDecision, reviewerToken, 'PATCH', { action: 'dismiss', note: 'Reviewed.' })).status, 403);
  await t.test('account deletion clears personal evidence while retaining other players’ decisions', async () => {
    const thread = await posts.save({ author: reporter, title: 'Private title', content: 'Original post' });
    const quoted = await comments.save({ author: reporter, post: thread, content: 'Private parent excerpt' });
    const otherReply = await comments.save({ author: reviewer, post: thread, parentReplyId: quoted.id, content: 'Independent reply' });
    await report(`/forum/posts/${thread.id}/comments/${otherReply.id}/report`, 'spam');
    const redact = user => db.transaction(manager => redactDeletedAccountModeration(manager, user.id, user.username));
    const table = `"${schema}".moderation_reports`;
    const previousNotices = await notices(targetToken);
    await redact(reporter);
    const [surviving] = await db.query(`SELECT reporter_username, details, post_title, parent_content, content
      FROM ${table} WHERE target_id = $1`, [otherReply.id]);
    assert.deepEqual(surviving, {
      reporter_username: '', details: null, post_title: null, parent_content: null, content: otherReply.content,
    });
    await redact(reviewer);
    const [reviewed] = await db.query(`SELECT reviewer_id, reviewer_username, appeal_reviewer_id, appeal_reviewer_username
      FROM ${table} WHERE appeal_response IS NOT NULL LIMIT 1`);
    assert.notEqual(reviewed.reviewer_id, reviewer.id);
    assert.notEqual(reviewed.appeal_reviewer_id, reviewer.id);
    assert.equal(reviewed.reviewer_username, '[Deleted User]');
    assert.equal(reviewed.appeal_reviewer_username, '[Deleted User]');
    assert.deepEqual(await notices(targetToken), previousNotices);
    await redact(target);
    assert.deepEqual(await notices(targetToken), []);
  });
});
