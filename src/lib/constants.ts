import type { Group, User } from '../types/models';

export const ADMIN_ONLY_MESSAGE =
  "Spiacente, solo l'Admin ha accesso a questa funzione";

export const REACTION_EMOJIS = ['🔥', '👑', '👏', '😂', '🤯', '💀'] as const;

export interface PastelColorOption {
  id: string;
  name: string;
  hex: string;
  softHex: string;
  deepHex: string;
}

/** Palette estratta da COLORS.jpg (LinkedIn Queens) */
export const QUEENS_PALETTE: PastelColorOption[] = [
  { id: 'sky', name: 'Azzurrino', hex: '#9CBCF8', softHex: '#EDF3FE', deepHex: '#2C5BB5' },
  { id: 'sage', name: 'Verde Pastello', hex: '#BCDCA4', softHex: '#F1F8EC', deepHex: '#3F6E2E' },
  { id: 'lemon', name: 'Giallino', hex: '#E8F094', softHex: '#FAFCEB', deepHex: '#6D7315' },
  { id: 'peach', name: 'Pesca', hex: '#F4CC98', softHex: '#FDF5EB', deepHex: '#965A16' },
  { id: 'lavender', name: 'Lilla', hex: '#B4A4DC', softHex: '#F3F0FA', deepHex: '#594291' },
  { id: 'rose', name: 'Rosa Cipria', hex: '#D4A0BC', softHex: '#F9F0F5', deepHex: '#843F65' },
  { id: 'coral', name: 'Corallo Morbido', hex: '#EC8064', softHex: '#FDF0EC', deepHex: '#A63C21' },
  { id: 'stone', name: 'Pietra Calda', hex: '#B8B0A0', softHex: '#F5F3EF', deepHex: '#5C5446' },
];

export const DEFAULT_GAMES_SEED = [
  {
    id: 'game-sumbreak',
    slug: 'sumbreak',
    name: 'SumBreak',
    pointsPerWin: 1,
    iconUrl: '/assets/games/sumbreak.jpg',
    accentColor: '#9CBCF8',
    sortOrder: 1,
  },
  {
    id: 'game-wend',
    slug: 'wend',
    name: 'Wend',
    pointsPerWin: 1,
    iconUrl: '/assets/games/wend.png',
    accentColor: '#E8F094',
    sortOrder: 2,
  },
  {
    id: 'game-queens',
    slug: 'queens',
    name: 'Queens',
    pointsPerWin: 2,
    iconUrl: '/assets/games/queens.jpg',
    accentColor: '#B4A4DC',
    sortOrder: 3,
  },
  {
    id: 'game-patches',
    slug: 'patches',
    name: 'Patches',
    pointsPerWin: 2,
    iconUrl: '/assets/games/patches.jpg',
    accentColor: '#BCDCA4',
    sortOrder: 4,
  },
  {
    id: 'game-zip',
    slug: 'zip',
    name: 'Zip',
    pointsPerWin: 2,
    iconUrl: '/assets/games/zip.png',
    accentColor: '#F4CC98',
    sortOrder: 5,
  },
] as const;

export function getDisplayName(user: Pick<User, 'firstName' | 'lastName' | 'role'>): string {
  if (user.role === 'admin') {
    return 'Admin';
  }
  return `${user.firstName} ${user.lastName}`.trim();
}

export function isGroupAdminUser(
  group: Pick<Group, 'createdBy' | 'adminIds'> | null | undefined,
  userId: string | undefined | null
): boolean {
  if (!group || !userId) return false;
  if (Array.isArray(group.adminIds) && group.adminIds.length > 0) {
    return group.adminIds.includes(userId);
  }
  return group.createdBy === userId;
}

export function getPaletteByHex(hex: string): PastelColorOption {
  const normalized = hex.toUpperCase();
  return (
    QUEENS_PALETTE.find((c) => c.hex.toUpperCase() === normalized) ?? QUEENS_PALETTE[0]
  );
}
