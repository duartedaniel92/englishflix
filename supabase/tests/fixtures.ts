import { randomInt } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import type { User } from "./harness";

// Dados de teste criados como superusuário (fora do RLS). Todos os arquivos compartilham o banco,
// então cada teste cria o próprio nível, com código e posição que não colidem com os de outro teste.
let nextPosition = 1000;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const insert = async (db: PGlite, sql: string, params: unknown[]): Promise<string> => {
  const { rows } = await db.query<{ id: string }>(sql, params);
  const id = rows[0]?.id;
  if (!id) throw new Error(`insert sem id: ${sql}`);
  return id;
};

export function createLevel(db: PGlite): Promise<string> {
  const code = `T${Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;
  return insert(db, "insert into public.levels (code, position) values ($1, $2) returning id", [code, nextPosition++]);
}

export async function createSeason(
  db: PGlite,
  options: { levelId?: string; status?: "draft" | "published" } = {},
): Promise<string> {
  const levelId = options.levelId ?? (await createLevel(db));
  return insert(db, "insert into public.seasons (level_id, position, title, status) values ($1, $2, 'Temporada de teste', $3) returning id", [
    levelId,
    nextPosition++,
    options.status ?? "published",
  ]);
}

export function createEpisode(
  db: PGlite,
  seasonId: string,
  options: { status?: "draft" | "published"; durationS?: number } = {},
): Promise<string> {
  return insert(
    db,
    `insert into public.episodes (season_id, position, title, youtube_video_id, channel_name, channel_url, duration_s, status)
     values ($1, $2, 'Episódio de teste', 'dQw4w9WgXcQ', 'Canal de teste', 'https://www.youtube.com/@canal', $3, $4) returning id`,
    [seasonId, nextPosition++, options.durationS ?? 600, options.status ?? "published"],
  );
}

/** Tabelas com os dados de cada aluno (coluna user_id). */
export const STUDENT_TABLES = [
  "user_season_state",
  "episode_progress",
  "flashcard_reviews",
  "my_list",
  "exam_attempts",
  "xp_events",
  "user_badges",
  "certificates",
  "video_reports",
];

/** Uma linha de cada tabela do aluno para `owner`, criada pelo servidor. */
export async function giveEverything(db: PGlite, owner: User): Promise<void> {
  const level = await createLevel(db);
  const season = await createSeason(db, { levelId: level });
  const episode = await createEpisode(db, season);
  const vocab = await db.query<{ id: string }>(
    "insert into public.vocabulary (episode_id, term, definition_pt) values ($1, 'hang out', 'sair') returning id",
    [episode],
  );
  const badge = await db.query<{ id: string }>("insert into public.badges (code, name, season_id) values ($1, 'Medalha', $2) returning id", [
    `medalha-${season.slice(0, 8)}`,
    season,
  ]);
  const [user, vocabulary, badgeId] = [owner.id, vocab.rows[0]?.id, badge.rows[0]?.id];
  // Ids gerados pelo próprio teste: interpolar é seguro aqui.
  await db.exec(`
    insert into public.xp_config (kind, amount) values ('episode', 10) on conflict (kind) do nothing;
    insert into public.user_season_state (user_id, season_id, state, source) values ('${user}', '${season}', 'unlocked', 'start');
    insert into public.episode_progress (user_id, episode_id) values ('${user}', '${episode}');
    insert into public.flashcard_reviews (user_id, vocabulary_id) values ('${user}', '${vocabulary}');
    insert into public.my_list (user_id, season_id) values ('${user}', '${season}');
    insert into public.exam_attempts (user_id, season_id, question_ids, expires_at)
      values ('${user}', '${season}', array[gen_random_uuid()], now() + interval '30 minutes');
    insert into public.xp_events (user_id, kind, amount, ref_id) values ('${user}', 'episode', 10, '${episode}');
    insert into public.user_badges (user_id, badge_id) values ('${user}', '${badgeId}');
    insert into public.certificates (user_id, level_id, code) values ('${user}', '${level}', upper(substr(md5(random()::text), 1, 12)));
    insert into public.video_reports (user_id, episode_id, reason) values ('${user}', '${episode}', 'broken');
  `);
}
