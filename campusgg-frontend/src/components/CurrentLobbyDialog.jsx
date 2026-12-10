import { ArrowUpRight, Crown, LogIn, Plus, TriangleAlert, UsersRound } from 'lucide-react'
import ConfirmationModal from './ConfirmationModal.jsx'
import './CurrentLobbyDialog.css'

function LobbyRow({ icon, label, name, children }) {
  return <div className="current-lobby-room">
    <span className="current-lobby-room-icon" aria-hidden="true">{icon}</span>
    <dl><dt>{label}</dt><dd title={name}>{name}</dd></dl>
    {children}
  </div>
}

export default function CurrentLobbyDialog({ confirmation, mode = 'join', destinationName = confirmation.destinationName,
  busy, error, onCancel, onView, onSwitch, returnFocus }) {
  const { currentLobbyId, currentLobbyName, consequence } = confirmation
  const creating = mode === 'create'
  const closing = consequence === 'close'
  let message = creating ? 'You’ll leave your current lobby when you create this one.' : 'You’ll leave your current lobby when you join this one.'
  if (closing) {
    message = <><TriangleAlert aria-hidden="true" size={17} /><span>You’re the last member. Leaving will close your current lobby and delete its chat history.</span></>
  } else if (consequence === 'transfer') {
    message = <><Crown aria-hidden="true" size={17} /><span>The next member will become host of your current lobby when you leave.</span></>
  }

  return <ConfirmationModal title="Already in a lobby" className={`current-lobby-dialog consequence-${consequence}`}
    showIcon={false} message={message} confirmLabel={`${closing ? 'Close' : 'Leave'} & ${creating ? 'create' : 'join'}`}
    cancelLabel={creating ? 'Keep editing' : 'Stay here'} destructive={closing}
    busy={busy} error={error} returnFocus={returnFocus} onCancel={onCancel} onConfirm={onSwitch}>
    <div className="current-lobby-rooms">
      <LobbyRow icon={<UsersRound size={19} />} label="Current lobby" name={currentLobbyName}>
        <button type="button" className="current-lobby-view" disabled={busy} onClick={() => onView(currentLobbyId)}>
          {creating ? 'Save draft & view' : 'View lobby'} <ArrowUpRight size={15} aria-hidden="true" />
        </button>
      </LobbyRow>
      <LobbyRow icon={creating ? <Plus size={20} /> : <LogIn size={19} />}
        label={creating ? 'Lobby to create' : 'Lobby to join'} name={destinationName} />
    </div>
  </ConfirmationModal>
}
