import { LocalApiRepository } from './localRepository';
import { SupabaseRepository } from './supabaseRepository';
import type { LinkStoryRepository } from './types';

let cachedRepo: LinkStoryRepository | null = null;

export function getRepository(): LinkStoryRepository {
  if (cachedRepo) return cachedRepo;

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (supabaseUrl && supabaseAnonKey) {
    cachedRepo = new SupabaseRepository(supabaseUrl, supabaseAnonKey);
  } else {
    cachedRepo = new LocalApiRepository();
  }

  return cachedRepo;
}

export function resetRepositoryForTests(customRepo?: LinkStoryRepository): void {
  cachedRepo = customRepo ?? null;
}

export type { LinkStoryRepository };
