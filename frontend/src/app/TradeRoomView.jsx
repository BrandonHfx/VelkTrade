import Inventory from '../components/Inventory';
import TradeBoard from '../components/TradeBoard';
import TradeChat from '../components/TradeChat';

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export default function TradeRoomView({
  room,
  roomUrl = '',
  user,
  inventory = [],
  viewedInventory = [],
  pendingRoomInvite,
  onInvitePlayer,
  onCancelPendingInvite,
  onMoveToOffer,
  onMoveToInventory,
  onAcceptTrade,
  onConfirmTrade,
  onSendChat,
  ownOfferedIds,
  otherOfferedIds,
  otherPlayer
}) {
  const ownIds = asArray(typeof ownOfferedIds === 'function' ? ownOfferedIds() : ownOfferedIds).map(Number);
  const otherIds = asArray(typeof otherOfferedIds === 'function' ? otherOfferedIds() : otherOfferedIds).map(Number);
  const other = typeof otherPlayer === 'function' ? otherPlayer() : otherPlayer;

  return (
    <div className="trade-room">
      <section className="card room-info-card">
        <h2>Live Room</h2>
        <p><strong>{room?.roomId}</strong></p>
        {roomUrl && <p>Room link: {roomUrl}</p>}
        <div className="inline-controls">
          {roomUrl && <button className="ghost" onClick={() => navigator.clipboard.writeText(roomUrl)}>Copy Link</button>}
          {room?.roomId && <button className="ghost" onClick={() => navigator.clipboard.writeText(room.roomId)}>Copy Room ID</button>}
        </div>
        <form className="room-invite-form" onSubmit={async event => {
          event.preventDefault();
          const input = event.currentTarget.elements.roomInviteUsername;
          const username = String(input.value || '').trim();
          if (!username) return;
          await onInvitePlayer?.(username);
          input.value = '';
        }}>
          <input name="roomInviteUsername" placeholder="Invite player username" />
          <button type="submit">Invite</button>
        </form>
      </section>

      {pendingRoomInvite && (
        <section className="card pending-room-invite-card">
          <h3>Room invite pending</h3>
          <p>Waiting for {pendingRoomInvite.username || pendingRoomInvite.toUsername || 'player'} to accept room {pendingRoomInvite.roomId}.</p>
          <div className="inline-controls"><button type="button" className="ghost" onClick={onCancelPendingInvite}>Dismiss</button></div>
        </section>
      )}

      <div className="trade-grid">
        <Inventory
          title="Your Inventory"
          items={asArray(inventory).filter(item => !ownIds.includes(Number(item?.id)))}
          droppableId="inventory-drop"
          onDoubleClickItem={onMoveToOffer}
          onClickItem={onMoveToOffer}
          onOfferItem={onMoveToOffer}
        />

        <Inventory
          title={`${other?.username || 'Other Player'} Inventory`}
          items={asArray(viewedInventory).filter(item => !otherIds.includes(Number(item?.id)))}
          readOnly
        />

        <TradeBoard
          room={room}
          currentUser={user}
          inventory={inventory}
          viewedInventory={viewedInventory}
          onAccept={onAcceptTrade}
          onConfirm={onConfirmTrade}
          onRemoveItem={onMoveToInventory}
        />

        <TradeChat room={room} currentUser={user} onSend={onSendChat} />
      </div>
    </div>
  );
}
