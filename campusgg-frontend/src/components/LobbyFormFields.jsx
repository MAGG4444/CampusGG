import GameSelect from './GameSelect.jsx'
import { experienceLevels, rolesForGame } from '../utils/profile.js'
import { participantLimitOptions } from '../utils/lobbyCapacity.js'
import { maxLobbyNameLength, maxDetailsLength } from '../utils/lobbyForm.js'

const tagOptions = [
  'All Categories',
  'Strategy',
  'LFG',
  'Meta Analysis',
  'Tournaments',
]

const visibilityOptions = [
  { label: 'Public', value: 'public' },
  { label: 'Private', value: 'private' },
  { label: 'Visible to Friends', value: 'friends' },
]

export default function LobbyFormFields({
  formData, errors, updateField, changeGame, toggleTag, toggleNeededRole,
  beforeTitle, afterGame, savedTags = [], memberCount = 0,
}) {
  return (
    <>
      <header className="create-post-header">
        {beforeTitle}
        <div className="create-post-title-main">
          <label className="sr-only" htmlFor="lobby-name">Lobby name</label>
          <input
            className="create-title-input"
            id="lobby-name"
            type="text"
            placeholder="Lobby name"
            value={formData.lobbyName}
            maxLength={maxLobbyNameLength}
            aria-describedby={errors.lobbyName ? 'lobby-name-error' : undefined}
            aria-invalid={Boolean(errors.lobbyName)}
            onChange={(event) => updateField('lobbyName', event.target.value)}
          />
          {errors.lobbyName && <div className="field-error" id="lobby-name-error" role="alert">{errors.lobbyName}</div>}
        </div>
        <div className="create-post-channel-control">
          <label className="sr-only" htmlFor="lobby-game">Game (optional)</label>
          <GameSelect
            id="lobby-game"
            value={formData.game}
            invalid={Boolean(errors.game)}
            describedBy={errors.game ? 'lobby-game-error' : undefined}
            onChange={changeGame}
          />
        </div>
        {afterGame}
      </header>

      {errors.game && <div className="field-error" id="lobby-game-error" role="alert">{errors.game}</div>}

      <div className="create-form-group create-post-content-group">
        <label
          className="sr-only"
          htmlFor="lobby-details"
        >
          Description (optional)
        </label>

        <textarea
          className="create-post-content-input"
          id="lobby-details"
          placeholder="Description (optional)"
          maxLength={maxDetailsLength}
          value={formData.details}
          aria-describedby={
            errors.details ? 'lobby-details-error' : undefined
          }
          aria-invalid={Boolean(errors.details)}
          onChange={(event) =>
            updateField('details', event.target.value)
          }
        />

        {errors.details ? (
          <div
            className="field-error"
            id="lobby-details-error"
          >
            {errors.details}
          </div>
        ) : null}
      </div>

      <section className="create-lobby-settings-panel" aria-label="Lobby settings">
        <div className="create-form-group create-settings-section">
          <label className="create-label" htmlFor="participant-limit">Max players</label>
          <select
            className="game-select"
            id="participant-limit"
            value={formData.participantLimit}
            aria-invalid={Boolean(errors.participantLimit)}
            aria-describedby={errors.participantLimit ? 'participant-limit-error' : undefined}
            onChange={(event) => updateField('participantLimit', event.target.value === 'unlimited' ? 'unlimited' : Number(event.target.value))}
          >
            {!participantLimitOptions.some(option => option.value === formData.participantLimit) && (
              <option value={formData.participantLimit}>{formData.participantLimit}</option>
            )}
            {participantLimitOptions.map((option) => (
              <option key={option.value} value={option.value} disabled={typeof option.value === 'number' && option.value < memberCount}>{option.label}</option>
            ))}
          </select>
          {errors.participantLimit && (
            <div className="field-error" id="participant-limit-error">{errors.participantLimit}</div>
          )}
        </div>

        <div className="create-form-group create-settings-section">
          <label className="create-label" htmlFor="visibility">Visibility</label>
          <select
            className="game-select"
            id="visibility"
            value={formData.visibility}
            aria-invalid={Boolean(errors.visibility)}
            aria-describedby={errors.visibility ? 'visibility-error' : undefined}
            onChange={(event) => updateField('visibility', event.target.value)}
          >
            {visibilityOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          {errors.visibility && (
            <div className="field-error" id="visibility-error">{errors.visibility}</div>
          )}
        </div>

        <div className="create-form-group create-settings-section create-lobby-tags">
          <span className="create-label">Tags</span>

          <div
            className="tag-row"
            aria-describedby={
              errors.tags ? 'tags-error' : undefined
            }
            aria-label="Choose Tags"
          >
            {[...new Set([...tagOptions, ...savedTags])].map((tag) => (
              <button
                className={`mini-chip ${
                  formData.tags.includes(tag)
                    ? 'mini-chip-dark'
                    : ''
                }`}
                key={tag}
                type="button"
                aria-pressed={formData.tags.includes(tag)}
                onClick={() => toggleTag(tag)}
              >
                {formData.tags.includes(tag) ? '▽ ' : ''}
                {tag}
              </button>
            ))}
          </div>

          {errors.tags ? (
            <div className="field-error" id="tags-error">
              {errors.tags}
            </div>
          ) : null}
        </div>
      </section>

      <details className="create-lobby-more-options">
        <summary className="create-lobby-options-summary"><span>More options</span></summary>
        <div className="create-lobby-optional-settings">
          <div className="create-form-group create-settings-section">
            <span className="create-label">Skill level</span>
            <div className="tag-row" aria-label="Skill level">
              <button
                className={`mini-chip ${formData.skillLevel === '' ? 'mini-chip-dark' : ''}`}
                type="button"
                aria-pressed={formData.skillLevel === ''}
                onClick={() => updateField('skillLevel', '')}
              >
                {formData.skillLevel === '' ? '▽ ' : ''}Any skill
              </button>
              {experienceLevels.map((level) => (
                <button
                  className={`mini-chip ${formData.skillLevel === level ? 'mini-chip-dark' : ''}`}
                  key={level}
                  type="button"
                  aria-pressed={formData.skillLevel === level}
                  onClick={() => updateField('skillLevel', level)}
                >
                  {formData.skillLevel === level ? '▽ ' : ''}
                  {level}
                </button>
              ))}
            </div>
          </div>

          {rolesForGame(formData.game).length > 0 ? (
            <div className="create-form-group create-settings-section">
              <span className="create-label">
                Roles needed <span>(optional)</span>
              </span>
              <div className="tag-row" aria-label="Roles needed">
                {rolesForGame(formData.game).map((role) => (
                  <button
                    className={`mini-chip ${formData.neededRoles.includes(role) ? 'mini-chip-dark' : ''}`}
                    key={role}
                    type="button"
                    aria-pressed={formData.neededRoles.includes(role)}
                    onClick={() => toggleNeededRole(role)}
                  >
                    {formData.neededRoles.includes(role) ? '▽ ' : ''}
                    {role}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </details>
    </>
  )
}
