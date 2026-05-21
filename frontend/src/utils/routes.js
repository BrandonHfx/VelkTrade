export function getAppBase() {
  const base = import.meta.env.BASE_URL || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export function getAppHomeUrl() {
  return `${window.location.origin}${getAppBase()}`;
}

export function makeRoomPath(roomId) {
  return `${window.location.origin}${getAppBase().replace(/\/$/, '')}/room/${encodeURIComponent(roomId)}`;
}

export function makeUserProfilePath(username) {
  return `${window.location.origin}${getAppBase().replace(/\/$/, '')}/user/${encodeURIComponent(username)}`;
}

export function getInitialRouteFromUrl() {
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

export function clearUserDeepLinkUrl() {
  const params = new URLSearchParams(window.location.search);
  const isUserQuery = params.has('user');
  const isUserPath = /(?:\/VelkTrade)?\/user\/([^\/?#]+)/i.test(window.location.pathname);
  if (isUserQuery || isUserPath) window.history.replaceState({}, '', getAppHomeUrl());
}
