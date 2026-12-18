export interface GameTarget {
  at: number; id: string; round: string; watch: boolean; hasRound: boolean;
  white: string; black: string; year: string; event: string; place: string; key: string;
}
export function gameTargets(chunks?: string[]): GameTarget[];
export function analysisGames(chunks?: string[]): GameTarget[];
export function gamePath(slug: string, id: string): string;
export function linkAnnotations(chunks: string[], slug?: string): string[];
