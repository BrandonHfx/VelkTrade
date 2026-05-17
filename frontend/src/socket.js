import { io } from 'socket.io-client';
import { API_URL, getToken } from './api';

export function createSocket() {
  return io(API_URL, {
    auth: {
      token: getToken()
    },
    transports: ['polling'],
    upgrade: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    timeout: 15000
  });
}
