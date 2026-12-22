export const ask = () => fetch('https://api.example.org/v1/health/live');
export const open = () => new WebSocket('wss://api.example.org');
