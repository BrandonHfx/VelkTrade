export default function AppTopbar({
  user,
  isAdmin = false,
  view,
  room,
  onDashboard,
  onProfile,
  onLogin,
  onLeaveRoom,
  onLogout
}) {
  return (
    <header className="topbar">
      <div>
        <h1>VelkTrade</h1>
        <p>{user ? `Logged in as ${user.username}${isAdmin ? ' · Admin' : ''}` : 'Viewing as guest'}</p>
      </div>

      <div className="inline-controls">
        {view !== 'dashboard' && user && <button className="ghost" onClick={onDashboard}>Dashboard</button>}
        {user && <button className="ghost" onClick={onProfile}>Profile</button>}
        {view === 'userProfile' && !user && <button onClick={onLogin}>Login / Register</button>}
        {room && <button className="ghost danger" onClick={onLeaveRoom}>Exit Room</button>}
        {user && <button onClick={onLogout}>Logout</button>}
      </div>
    </header>
  );
}
