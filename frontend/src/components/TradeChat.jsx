import { useEffect, useMemo, useRef, useState } from 'react';

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export default function TradeChat({ disabled, messages = [], currentUser, onSend = () => {} }) {
  const safeMessages = useMemo(() => asArray(messages), [messages]);
  const [message, setMessage] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), [safeMessages]);

  function submit(event) {
    event.preventDefault();
    const clean = message.trim();
    if (!clean) return;
    onSend(clean);
    setMessage('');
  }

  return (
    <section className="card chat-panel">
      <div className="panel-title-row">
        <h2>Trade Chat</h2>
        <span className="status-pill">Realtime</span>
      </div>

      <div className="chat-log">
        {safeMessages.length === 0 && <p className="muted">No messages yet.</p>}
        {safeMessages.map((item, index) => {
          const mine = Number(item?.userId) === Number(currentUser?.id);
          return (
            <div className={mine ? 'chat-message mine' : 'chat-message'} key={item?.id || `${item?.createdAt || 'msg'}-${index}`}>
              <strong>{item?.username || 'Player'}</strong>
              <p>{item?.message || ''}</p>
              <small>{item?.createdAt ? new Date(item.createdAt).toLocaleTimeString() : ''}</small>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form className="chat-form" onSubmit={submit}>
        <input value={message} onChange={e => setMessage(e.target.value)} disabled={disabled} maxLength={500} placeholder={disabled ? 'Join a 1v1 room to chat' : 'Send a trade message...'} />
        <button disabled={disabled}>Send</button>
      </form>
    </section>
  );
}
