import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors
} from '@dnd-kit/core';

import { api, clearToken, getToken } from './api';
import { createSocket } from './socket';
import AuthForm from './components/AuthForm';
import Dashboard from './components/Dashboard';
import Inventory from './components/Inventory';
import TradeBoard from './components/TradeBoard';
import TradeChat from './components/TradeChat';
import AdminPanel from './components/AdminPanel';
import Trades from './components/Trades';
import TradeOfferPanel from './components/TradeOfferPanel';
import UserInventoryPage from './components/UserInventoryPage';
import Bazaar from './components/Bazaar';
import Notifications from './components/Notifications';
import ActivityCenter from './components/ActivityCenter.jsx';
import UnifiedItemExperience from './components/UnifiedItemExperience.jsx';

function parseDraggedItemId(active) {
  const dataItemId = active?.data?.current?.itemId;
  if (dataItemId !== undefined && dataItemId !== null) {
    const itemId = Number(dataItemId);
    return Number.isFinite(itemId) ? itemId : null;
  }

  const raw = String(active?.id || '');
  const cleaned = raw.replace(/^(inventory-item|offer-item|inv|offer|own|their|selected)-/, '');
  const itemId = Number(cleaned);

  return Number.isFinite(itemId) ? itemId : null;
}

function normalizeIds(ids) {
  return Array.from(new Set((ids || []).map(Number))).filter(Number.isFinite);
}

function normalizeIcInput(value) {
  const raw = String(value || '').trim().replace(/^\$\s*/, '');
  if (!raw) return '';

  const withoutIc = raw.replace(/\bic\b/ig, '').trim();

  if (/^\d+(\.\d+)?$/.test(withoutIc.replace(/,/g, ''))) {
    const [whole, decimal] = withoutIc.replace(/,/g, '').split('.');
    const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${decimal !== undefined ? `${withCommas}.${decimal}` : withCommas} IC`;
  }

  if (/^\d+(\.\d+)?\s*[kmb]$/i.test(withoutIc)) {
    return `${withoutIc} IC`;
  }

  if (/\bic\b/i.test(raw)) {
    return raw.replace(/\bic\b/i, 'IC');
  }

  return `${raw} IC`;
}

function tradeCollisionDetection(args) {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) return pointerCollisions;
  return rectIntersection(args);
}

function getInitialRouteFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const queryRoom = params.get('room');
  const queryUser = params.get('user');

  if (queryRoom) return { type: 'room', value: queryRoom.trim() };
  if (queryUser) return { type: 'user', value: queryUser.trim() };

  const roomMatch = window.location.pathname.match(/(?:\/VelkTrade)?\/room\/([a-zA-Z0-9_-]+)/i);
  if (roomMatch?.[1]) return { type: 'room', value: roomMatch[1] };

  const userMatch = window.location.pathname.match(/(?:\/VelkTrade)?\/user\/([^\/?#]+)/i);
  if (userMatch?.[1]) return { type: 'user', value: decodeURIComponent(userMatch[1]) };

  return { type: '', value: '' };
}

function getAppHomeUrl() {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${window.location.origin}${cleanBase}`;
}

function clearUserDeepLinkUrl() {
  const params = new URLSearchParams(window.location.search);
  const isUserQuery = params.has('user');
  const isUserPath = /(?:\/VelkTrade)?\/user\/([^\/?#]+)/i.test(window.location.pathname);

  if (isUserQuery || isUserPath) {
    window.history.replaceState({}, '', getAppHomeUrl());
  }
}

function makeRoomPath(roomId) {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${window.location.origin}${cleanBase}/room/${roomId}`;
}

function makeUserProfilePath(username) {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${window.location.origin}${cleanBase}/user/${encodeURIComponent(username)}`;
}

function userIsAdmin(user) {
  const username = String(user?.username || '').trim().toLowerCase();
  return Boolean(
    user?.isAdmin ||
    user?.is_admin ||
    user?.admin ||
    user?.isDeveloper ||
    user?.is_developer ||
    user?.role === 'admin' ||
    user?.role === 'developer' ||
    user?.highestBadge === 'admin' ||
    user?.highestBadge === 'developer' ||
    username === 'salt' ||
    username === 'velkon'
  );
}

async function toggleBuyRequest() {
  return null;
}

export default function App() {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 2 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 90, tolerance: 8 } })
  );

  const initialRoute = useMemo(() => getInitialRouteFromUrl(), []);
  const [view, rawSetView] = useState(initialRoute.type === 'user' ? 'userProfile' : 'dashboard');
  const [user, setUser] = useState(null);
  const [socket, setSocket] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [viewUsername, setViewUsername] = useState('');
  const [viewedInventory, setViewedInventory] = useState([]);
  const [trades, setTrades] = useState([]);
  const [buyRequests, setBuyRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notificationPrefs, setNotificationPrefs] = useState({
    offlineTrades: true,
    counters: true,
    roomInvites: true,
    inviteResponses: true,
    soundVolume: 0.5,
    flashTab: true
  });
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [pendingRoomInvite, setPendingRoomInvite] = useState(null);
  const [{}, setTradeStatuses] = useState({});
  const [focusedTradeId, setFocusedTradeId] = useState(null);
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');
  const [activeDragItem, setActiveDragItem] = useState(null);
  const [counterTrade, setCounterTrade] = useState(null);
  const [offerTargetUsername, setOfferTargetUsername] = useState('');
  const [pendingRoomId, setPendingRoomId] = useState(initialRoute.type === 'room' ? initialRoute.value : '');

  const [profileUsername, setProfileUsername] = useState(initialRoute.type === 'user' ? initialRoute.value : '');
  const [profileUser, setProfileUser] = useState(null);
  const [profileItems, setProfileItems] = useState([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [loginRequiredMessage, setLoginRequiredMessage] = useState('');

  const [bioDraft, setBioDraft] = useState('');
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioMessage, setBioMessage] = useState('');
  const [undoDelete, setUndoDelete] = useState(null);

  const userRef = useRef(null);
  const roomRef = useRef(null);
  const socketRef = useRef(null);
  const joinedInitialRoomRef = useRef(false);
  const undoTimerRef = useRef(null);
  const previousRoomPlayerIdsRef = useRef([]);
  const awayTimerRef = useRef(null);

  function setView(nextView) {
    if (nextView !== 'userProfile') {
      clearUserDeepLinkUrl();
    }

    rawSetView(nextView);
  }

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {

  async function cancelPendingRoomInvite() {
    setPendingRoomInvite(null);
  }



async function invitePlayerToRoom(username) {
    setError('');

    let activeRoomId = room?.roomId;

    if (!activeRoomId) {
      const data = await api('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({})
      });

      const nextRoom = data.room || data;
      activeRoomId = nextRoom.roomId || nextRoom.id;

      if (nextRoom) {
        setRoom(nextRoom);
        roomRef.current = nextRoom;
      }

      setView('trade');
    }

    if (!activeRoomId) throw new Error('Could not create or find a trade room.');

    const data = await api(`/api/rooms/${encodeURIComponent(activeRoomId)}/invite`, {
      method: 'POST',
      body: JSON.stringify({ username })
    });

    setPendingRoomInvite(data.invite || { username, roomId: activeRoomId });
    return data;
  }



  async function acceptPendingRoomInvite() {
    if (!pendingRoomInvite?.roomId) return;
    await joinRoom(pendingRoomInvite.roomId);
    setPendingRoomInvite(null);
  }



  async function declinePendingRoomInvite() {
    if (pendingRoomInvite?.roomId) {
      await api(`/api/rooms/${encodeURIComponent(pendingRoomInvite.roomId)}/invite/decline`, {
        method: 'POST'
      }).catch(() => {});
    }

    setPendingRoomInvite(null);
  }



  async function acceptRoomInviteNotification(notification) {
    const roomId = notification?.payload?.roomId;
    if (!roomId) return;

    await markNotificationRead(notification.id);
    await joinRoom(roomId);
  }



  async function declineRoomInviteNotification(notification) {
    const roomId = notification?.payload?.roomId;

    if (roomId) {
      await api(`/api/rooms/${encodeURIComponent(roomId)}/invite/decline`, {
        method: 'POST'
      }).catch(() => {});
    }

    if (notification?.id) {
      await markNotificationRead(notification.id);
    }
  }



  function shouldKeepNotificationVisible(notification, statuses = {}) {
    if (!notification) return false;

    const type = notification.type || '';
    const payload = notification.payload || {};
    const tradeId = payload.tradeId;

    if (['offline_trade', 'counter_offer', 'trade_summary'].includes(type)) {
      if (!tradeId) return !notification.seen;
      return statuses[tradeId] !== 'completed' && statuses[tradeId] !== 'declined';
    }

    if (type === 'room_invite') {
      return !notification.seen;
    }

    return !notification.seen;
  }

  async function restoreSession() {
    if (!getToken()) return;

    try {
      const data = await api('/api/me');
      if (data.user) {
        setUser(data.user);
        setBioDraft(data.user.bio || '');
        await refreshAllForUser(data.user);
      }
    } catch {
      clearToken();
    }
  }

  restoreSession();

  return () => {
    if (awayTimerRef.current) window.clearTimeout(awayTimerRef.current);
  };
  }, []);

  async function refreshAllForUser(targetUser = user) {
    if (!targetUser) return;

    const data = await api('/api/me');
    if (data.user) {
      setUser(data.user);
      setBioDraft(data.user.bio || '');
    }

    await Promise.all([
      refreshInventory(targetUser.username),
      loadTrades(),
      loadNotifications()
    ]);
  }

  async function refreshRoomInventories(activeRoom = roomRef.current, activeUser = userRef.current) {
    if (!activeUser) return;

    const otherPlayer = activeRoom?.players?.find(player => Number(player.id) !== Number(activeUser.id));

    await refreshInventory(activeUser.username);

    if (otherPlayer?.username) {
      await loadViewedInventory(otherPlayer.username);
    }
  }

  async function refreshInventory(username) {
    const data = await api(`/api/inventory/${encodeURIComponent(username)}`);
    setInventory(data.items || []);
  }

  async function loadViewedInventory(username = viewUsername) {
    if (!username) return;

    const data = await api(`/api/inventory/${encodeURIComponent(username)}`);
    setViewedInventory(data.items || []);
  }

  async function loadUserProfile(username = profileUsername) {
    const cleanUsername = String(username || '').trim();
    if (!cleanUsername) return;

    setProfileLoading(true);
    setProfileError('');

    try {
      const data = await api(`/api/profile/${encodeURIComponent(cleanUsername)}`);

      if (!data.user) {
        setProfileUser(null);
        setProfileItems([]);
        setProfileError('Player not found.');
      } else {
        setProfileUser(data.user);
        setProfileItems(data.items || []);
        setProfileUsername(data.user.username);
      }
    } catch (err) {
      setProfileError(err.message || 'Could not load inventory.');
    } finally {
      setProfileLoading(false);
    }
  }


  async function loadNotifications() {
    if (!getToken()) return;

    const data = await api('/api/notifications');
    const nextTradeStatuses = data.tradeStatuses || {};
    setTradeStatuses(nextTradeStatuses);
    setNotifications((data.notifications || []).filter(notification => shouldKeepNotificationVisible(notification, nextTradeStatuses)));
    setNotificationPrefs(data.preferences || notificationPrefs);
    setOnlineUsers(data.onlineUsers || []);
  }
  function playNotificationSound() {
    const volume = Number(notificationPrefs.soundVolume ?? 0.5);
    if (volume <= 0) return;

    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const context = new AudioContext();
      const now = context.currentTime;

      // Soft, deep water-drop style notification:
      // a low sine tone with a quick downward pitch glide,
      // subtle filtered overtone, soft attack, and smooth decay.
      const drop = context.createOscillator();
      const overtone = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      const overtoneGain = context.createGain();

      drop.type = 'sine';
      overtone.type = 'triangle';

      drop.frequency.setValueAtTime(420, now);
      drop.frequency.exponentialRampToValueAtTime(185, now + 0.18);

      overtone.frequency.setValueAtTime(840, now);
      overtone.frequency.exponentialRampToValueAtTime(370, now + 0.14);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.2);
      filter.Q.setValueAtTime(2.2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume * 0.18, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

      overtoneGain.gain.setValueAtTime(volume * 0.035, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      drop.connect(filter);
      filter.connect(gain);
      gain.connect(context.destination);

      overtone.connect(overtoneGain);
      overtoneGain.connect(filter);

      drop.start(now);
      overtone.start(now);
      drop.stop(now + 0.38);
      overtone.stop(now + 0.18);

      setTimeout(() => {
        context.close();
      }, 460);
    } catch {
      // Browser may block audio until user interaction.
    }
  }

  async function saveNotificationPreferences(preferences) {
    const data = await api('/api/notification-preferences', {
      method: 'PUT',
      body: JSON.stringify(preferences)
    });

    setNotificationPrefs(data.preferences || preferences);
  }

  async function markNotificationRead(id) {
    await api(`/api/notifications/${id}/read`, { method: 'POST' });
    await loadNotifications();
  }

  async function markAllNotificationsRead() {
    await api('/api/notifications/read-all', { method: 'POST' });
    await loadNotifications();
  }

  async function loadTrades() {
    if (!getToken()) return;

    const data = await api('/api/trades');
    setTrades(data.trades || []);
    setBuyRequests(data.buyRequests || []);
  }

  async function saveBio(event) {
    event.preventDefault();
    setBioMessage('');

    const data = await api('/api/me/profile', {
      method: 'PUT',
      body: JSON.stringify({ bio: bioDraft })
    });

    if (data.user) {
      setUser(data.user);
      setBioDraft(data.user.bio || '');
      setIsEditingBio(false);
    }

    setBioMessage('Bio saved.');
  }



  async function updateOnlineVisibility(showOnline) {
    const data = await api('/api/me/online-visibility', {
      method: 'PUT',
      body: JSON.stringify({ showOnline })
    });

    if (data.user) {
      setUser(data.user);
      setBioDraft(data.user.bio || '');
    }
  }

  async function updateBazaarInventoryVisibility(showBazaarInventory) {
    const data = await api('/api/me/bazaar-visibility', {
      method: 'PUT',
      body: JSON.stringify({ showBazaarInventory })
    });

    if (data.user) {
      setUser(data.user);
      setBioDraft(data.user.bio || '');
    }
  }

  function notifyRoomInventoryUpdated() {
    const activeRoom = roomRef.current;

    if (activeRoom?.roomId) {
      socketRef.current?.emit('inventory:updated', { roomId: activeRoom.roomId });
    }
  }

  async function addImgurItem(image) {
    await api('/api/items', {
      method: 'POST',
      body: JSON.stringify({ image })
    });

    await refreshInventory(user.username);
    notifyRoomInventoryUpdated();
  }

  async function deleteItem(itemId) {
    const item = inventory.find(entry => Number(entry.id) === Number(itemId));

    const result = await api(`/api/items/${itemId}`, {
      method: 'DELETE'
    });

    const deletedItem = result.item || item;

    await refreshInventory(user.username);
    notifyRoomInventoryUpdated();

    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }

    setUndoDelete({ item: deletedItem });

    undoTimerRef.current = window.setTimeout(() => {
      setUndoDelete(null);
    }, 10000);
  }

  async function undoDeleteItem() {
    if (!undoDelete?.item?.image) return;

    await api('/api/items', {
      method: 'POST',
      body: JSON.stringify({
        image: undoDelete.item.image,
        title: undoDelete.item.title,
        price: undoDelete.item.price || ''
      })
    });

    setUndoDelete(null);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }

    await refreshInventory(user.username);
  }

  async function updateItemPrice(itemId, price) {
    await api(`/api/items/${itemId}/price`, {
      method: 'PUT',
      body: JSON.stringify({ price: normalizeIcInput(price) })
    });

    await refreshInventory(user.username);
  }

  function returnToDashboard() {
    setCounterTrade(null);
    setOfferTargetUsername('');
    setView('dashboard');
  }

  async function createRoom() {
    const data = await api('/api/rooms', { method: 'POST' });
    setRoom(data.room);
    joinedInitialRoomRef.current = true;
    setView('trade');
  }

  async function joinRoom(roomIdInput = pendingRoomId) {
    const roomId = String(roomIdInput || '').trim();
    if (!roomId) return;

    const data = await api(`/api/rooms/${encodeURIComponent(roomId)}/join`, { method: 'POST' });
    setRoom(data.room);
    joinedInitialRoomRef.current = true;
    setPendingRoomId('');
    setView('trade');
  }

  async function leaveRoom() {
    if (roomRef.current?.roomId) {
      await api(`/api/rooms/${encodeURIComponent(roomRef.current.roomId)}/leave`, { method: 'POST' }).catch(() => {});
    }

    setRoom(null);
    setViewedInventory([]);
    returnToDashboard();
  }

  async function loadRoom(roomId) {
    const data = await api(`/api/rooms/${encodeURIComponent(roomId)}`);
    setRoom(data.room);

    if (data.room?.players) {
      const otherPlayer = data.room.players.find(player => Number(player.id) !== Number(userRef.current?.id));
      if (otherPlayer?.username) {
        setViewUsername(otherPlayer.username);
        await loadViewedInventory(otherPlayer.username);
      }
    }
  }

  useEffect(() => {
    if (!socket || !user) return;

    socket.on('room:updated', async nextRoom => {
      setRoom(nextRoom);
      await refreshRoomInventories(nextRoom, userRef.current);
    });

    socket.on('trade:accepted', nextRoom => {
      setRoom(nextRoom);
    });

    socket.on('trade:completed', async nextRoom => {
      setRoom(nextRoom);
      await refreshInventory(userRef.current.username);
      await loadTrades();
    });

    socket.on('trade:room-closed', () => {
      setRoom(null);
      setViewedInventory([]);
      returnToDashboard();
    });

    socket.on('room:invite', invite => {
      setPendingRoomInvite(invite);
      loadNotifications();
      playNotificationSound();
    });

    socket.on('notifications:updated', () => {
      loadNotifications();
      playNotificationSound();
    });

    return () => {
      socket.off('room:updated');
      socket.off('trade:accepted');
      socket.off('trade:completed');
      socket.off('trade:room-closed');
      socket.off('room:invite');
      socket.off('notifications:updated');
    };
  }, [socket, user]);

  useEffect(() => {
    if (!user || !getToken()) return;

    const nextSocket = createSocket();
    setSocket(nextSocket);
    socketRef.current = nextSocket;

    nextSocket.on('connect', () => {
      nextSocket.emit('presence:update', { view, roomId: roomRef.current?.roomId || null });
    });

    return () => {
      nextSocket.disconnect();
      socketRef.current = null;
    };
  }, [user]);

  useEffect(() => {
    socketRef.current?.emit?.('presence:update', { view, roomId: room?.roomId || null });
  }, [view, room?.roomId]);

  useEffect(() => {
    if (!user || initialRoute.type !== 'room' || joinedInitialRoomRef.current) return;

    joinedInitialRoomRef.current = true;
    joinRoom(initialRoute.value);
  }, [user, initialRoute]);

  useEffect(() => {
    if (view === 'userProfile') {
      loadUserProfile(profileUsername);
    }
  }, [view, profileUsername]);

  function moveToOffer(itemId) {
    if (!room) return;

    socketRef.current?.emit('trade:offer:add', {
      roomId: room.roomId,
      itemId
    });
  }

  function moveToInventory(itemId) {
    if (!room) return;

    socketRef.current?.emit('trade:offer:remove', {
      roomId: room.roomId,
      itemId
    });
  }

  function itemById(itemId) {
    return inventory.find(item => Number(item.id) === Number(itemId)) || viewedInventory.find(item => Number(item.id) === Number(itemId));
  }

  function ownOfferedIds() {
    if (!room || !user) return [];
    return normalizeIds(room.offers?.[user.id] || []);
  }

  function otherPlayer() {
    if (!room || !user) return null;
    return room.players.find(player => Number(player.id) !== Number(user.id));
  }

  function otherOfferedIds() {
    const other = otherPlayer();
    if (!room || !other) return [];
    return normalizeIds(room.offers?.[other.id] || []);
  }

  function handleDragStart(event) {
    const itemId = parseDraggedItemId(event.active);
    setActiveDragItem(itemId ? itemById(itemId) : null);
  }

  function handleDragEnd(event) {
    const { active, over } = event;
    setActiveDragItem(null);

    if (!over) return;

    const itemId = parseDraggedItemId(active);
    if (!itemId) return;

    if (over.id === 'my-offer-drop') {
      moveToOffer(itemId);
    }

    if (over.id === 'inventory-drop') {
      moveToInventory(itemId);
    }
  }

  function acceptTrade() {
    socketRef.current?.emit('trade:accept', { roomId: roomRef.current?.roomId });
  }

  function confirmTrade() {
    socketRef.current?.emit('trade:confirm', { roomId: roomRef.current?.roomId });
  }

  function sendChatMessage(message) {
    if (!roomRef.current) return;

    socketRef.current?.emit('chat:send', {
      roomId: roomRef.current.roomId,
      message
    });
  }

  function viewMyProfile() {
    if (!user?.username) return;
    window.location.href = makeUserProfilePath(user.username);
  }

  function logout() {
    clearUserDeepLinkUrl();
    clearToken();
    window.location.href = getAppHomeUrl();
  }

  function openCounter(trade) {
    setCounterTrade(trade);
    setOfferTargetUsername('');
    setView('offer');
  }

  function startTradeWith(username) {
    if (!user) {
      setLoginRequiredMessage(`Log in or register to start a trade with ${username}.`);
      setView('login');
      return;
    }

    setOfferTargetUsername(username);
    setCounterTrade(null);
    setView('offer');
  }

  async function checkTradeNotification(notification) {
    const tradeId = notification?.payload?.tradeId;

    if (notification?.id) {
      await markNotificationRead(notification.id);
    }

    await loadTrades();

    if (tradeId) {
      setFocusedTradeId(Number(tradeId));
    }

    setView('trades');
  }

  function navigateFromDashboard(nextView) {
    setView(nextView);
  }

  const roomUrl = room?.roomId ? makeRoomPath(room.roomId) : '';
  const isAdmin = userIsAdmin(user);

  if (!user && view !== 'userProfile' && view !== 'login') {
    return <AuthForm onLogin={setUser} />;
  }

  if (!user && view === 'login') {
    return (
      <main className="app-shell">
        {loginRequiredMessage && <p className="error">{loginRequiredMessage}</p>}
        <AuthForm onLogin={setUser} />
      </main>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={tradeCollisionDetection}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveDragItem(null)}
    >

      {user && (
        <UnifiedItemExperience currentUser={user} />
      )}


      {user && (
        <ActivityCenter
          currentUser={user}
          onlineUsers={Array.isArray(onlineUsers) ? onlineUsers : []}
          currentRoomId={room?.roomId || ''}
          onInvitePlayer={typeof invitePlayerToRoom !== 'undefined' ? invitePlayerToRoom : (() => {})}
        />
      )}


<main className="app-shell">
        <header className="topbar">
          <div>
            <h1>VelkTrade</h1>
            <p>{user ? `Logged in as ${user.username}${isAdmin ? ' · Admin' : ''}` : 'Viewing as guest'}</p>
          </div>

          <div className="inline-controls">
            {view !== 'dashboard' && user && (
              <button className="ghost" onClick={returnToDashboard}>Dashboard</button>
            )}

            {user && (
              <button className="ghost" onClick={viewMyProfile}>Profile</button>
            )}

            {view === 'userProfile' && !user && (
              <button onClick={() => setView('login')}>Login / Register</button>
            )}

            {room && (
              <button className="ghost danger" onClick={leaveRoom}>Exit Room</button>
            )}

            {user && <button onClick={logout}>Logout</button>}
          </div>
        </header>

        {error && <div className="error">{error}</div>}

        {view === 'userProfile' && (
          <UserInventoryPage
            username={profileUsername}
            userRecord={profileUser}
            items={profileItems}
            loading={profileLoading}
            error={profileError}
            isLoggedIn={Boolean(user)}
            currentUsername={user?.username}
            loginRequiredMessage={loginRequiredMessage}
            onLoad={loadUserProfile}
            onBack={() => user ? setView('dashboard') : setView('login')}
            onStartTrade={startTradeWith}
            onLoginRequired={startTradeWith}
            onToggleBuyRequest={toggleBuyRequest}
          />
        )}

        {user && view === 'dashboard' && (
          <Dashboard
            user={user}
            isAdmin={isAdmin}
            inventory={inventory}
            trades={trades}
            onNavigate={navigateFromDashboard}
            onCreateRoom={createRoom}
            onJoinRoom={joinRoom}
          />
        )}

        {user && view === 'inventory' && (
          <>
<section className="card inventory-profile-controls-card">
              <div className="inventory-profile-header">
                <div>
                  <h2>Profile Bio</h2>
                  {!isEditingBio && (
                    <p className="profile-bio-display">
                      {user.bio || 'No bio set.'}
                    </p>
                  )}
                </div>

                <div className="inventory-profile-actions">
                  <button
                    type="button"
                    className="bio-pencil-button ghost"
                    title={isEditingBio ? 'Cancel editing bio' : 'Edit bio'}
                    aria-label={isEditingBio ? 'Cancel editing bio' : 'Edit bio'}
                    onClick={() => {
                      if (isEditingBio) {
                        setBioDraft(user.bio || '');
                        setIsEditingBio(false);
                      } else {
                        setIsEditingBio(true);
                      }
                    }}
                  >
                    ✎
                  </button>

                  <button
                    type="button"
                    className="compact-status-toggle"
                    onClick={() => updateBazaarInventoryVisibility(user.showBazaarInventory === false)}
                    title={user.showBazaarInventory === false ? 'Show inventory on Bazaar' : 'Hide inventory from Bazaar'}
                  >
                    Bazaar <span className={user.showBazaarInventory === false ? 'status-dot off' : 'status-dot on'} />
                  </button>

                  <button
                    type="button"
                    className="compact-status-toggle"
                    onClick={() => updateOnlineVisibility(user.showOnline === false)}
                    title={user.showOnline === false ? 'Appear online' : 'Appear offline'}
                  >
                    Online <span className={user.showOnline === false ? 'status-dot off' : 'status-dot on'} />
                  </button>
                </div>
              </div>

              {isEditingBio && (
                <form
                  className="bio-edit-form"
                  onSubmit={event => {
                    event.preventDefault();
                    saveBio();
                  }}
                >
                  <textarea
                    value={bioDraft}
                    onChange={event => setBioDraft(event.target.value)}
                    placeholder="Add a short bio for your profile..."
                    rows={3}
                  />

                  <div className="inline-controls">
                    <button type="submit">Save Bio</button>
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => {
                        setBioDraft(user.bio || '');
                        setIsEditingBio(false);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>

            <Inventory
              title="My Inventory"
              items={inventory}
              droppableId="inventory-drop"
              onAddImgurItem={addImgurItem}
              onDeleteItem={deleteItem}
              onDoubleClickItem={moveToOffer}
              onOfferItem={room ? moveToOffer : undefined}
              onUpdatePrice={updateItemPrice}
            />
          </>
        )}

        {user && view === 'bazaar' && (
          <Bazaar currentUser={user} />
        )}

        {user && view === 'admin' && isAdmin && (
          <AdminPanel currentUser={user} />
        )}

        {user && view === 'trades' && (
          <Trades
            currentUser={user}
            trades={trades}
            buyRequests={buyRequests}
            focusedTradeId={focusedTradeId}
            onRefresh={loadTrades}
            onCounter={openCounter}
            onFocusHandled={() => setFocusedTradeId(null)}
          />
        )}

        {user && view === 'offer' && (
          <TradeOfferPanel
            currentUser={user}
            inventory={inventory}
            targetUsername={offerTargetUsername}
            counterTrade={counterTrade}
            onCreated={async () => {
              await loadTrades();
              setCounterTrade(null);
              setOfferTargetUsername('');
              setView('trades');
            }}
            onCancel={returnToDashboard}
          />
        )}

        {user && view === 'view' && (
          <Inventory
            title={`Viewing ${viewUsername || 'Player'}'s Inventory`}
            items={viewedInventory}
            readOnly
            usernameValue={viewUsername}
            onUsernameChange={setViewUsername}
            onSearch={() => loadViewedInventory(viewUsername)}
          />
        )}

        {user && view === 'trade' && room && (
          <div className="trade-room">
            <section className="card room-info-card">
              <h2>Live Room</h2>
              <p><strong>{room.roomId}</strong></p>
              {roomUrl && <p>Room link: {roomUrl}</p>}
              <div className="inline-controls">
                {roomUrl && <button className="ghost" onClick={() => navigator.clipboard.writeText(roomUrl)}>Copy Link</button>}
                <button className="ghost" onClick={() => navigator.clipboard.writeText(room.roomId)}>Copy Room ID</button>
              </div>
              <form className="room-invite-form" onSubmit={async event => {
                event.preventDefault();
                const input = event.currentTarget.elements.roomInviteUsername;
                const username = String(input.value || '').trim();
                if (!username) return;
                await invitePlayerToRoom(username);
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
                <div className="inline-controls">
                  <button type="button" className="ghost" onClick={cancelPendingRoomInvite}>Dismiss</button>
                </div>
              </section>
            )}

            <div className="trade-grid">
              <Inventory
                title="Your Inventory"
                items={inventory.filter(item => !ownOfferedIds().includes(Number(item.id)))}
                droppableId="inventory-drop"
                onDoubleClickItem={moveToOffer}
                onClickItem={moveToOffer}
                onOfferItem={moveToOffer}
              />

              <Inventory
                title={`${otherPlayer()?.username || 'Other Player'} Inventory`}
                items={viewedInventory.filter(item => !otherOfferedIds().includes(Number(item.id)))}
                readOnly
              />

              <TradeBoard
                room={room}
                currentUser={user}
                inventory={inventory}
                viewedInventory={viewedInventory}
                onAccept={acceptTrade}
                onConfirm={confirmTrade}
                onRemoveItem={moveToInventory}
              />

              <TradeChat room={room} currentUser={user} onSend={sendChatMessage} />
            </div>
          </div>
        )}

        {undoDelete && (
          <div className="undo-toast">
            <span>Deleted {undoDelete.item?.title || 'item'}.</span>
            <button onClick={undoDeleteItem}>Undo</button>
          </div>
        )}
      </main>

      <DragOverlay>
        {activeDragItem ? (
          <div className="drag-overlay-card">
            <img src={activeDragItem.image} alt={activeDragItem.title} />
            <span>{activeDragItem.title}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
