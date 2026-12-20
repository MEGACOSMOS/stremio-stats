// Confirma a tradução do histórico do Nuvio para o formato do Stremio
// (bun scripts/testar-nuvio.mjs): datas nos três formatos, episódios e
// séries de fora, filmes a meio, o limiar dos 90 % e as contas que se seguem.
import { bibliotecaDoNuvio, instanteNuvio } from '../public/nuvio.js';
import { lerBiblioteca, resumoBase } from '../public/estatisticas.js';

let falhas = 0;
const confere = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}${ok ? '' : ` — deu ${JSON.stringify(obtido)}, devia dar ${JSON.stringify(esperado)}`}`);
};

const ms = Date.UTC(2026, 2, 15, 21, 30, 0);
confere('data em milissegundos', instanteNuvio(ms), ms);
confere('data compacta (aaaammddhhmmss, UTC)', instanteNuvio(20260315213000), ms);
confere('data em segundos', instanteNuvio(ms / 1000), ms);
confere('sem data', [instanteNuvio(0), instanteNuvio(null), instanteNuvio('x')], [null, null, null]);

const H = 3600 * 1000;
const dia = (d, h = 21) => Date.UTC(2026, 0, d, h);
const vistos = [
  { content_id: 'tt0111161', content_type: 'movie', title: 'The Shawshank Redemption', season: null, episode: null, watched_at: dia(3) },
  // O mesmo filme visto outra vez: fica a data mais recente.
  { content_id: 'tt0111161', content_type: 'movie', title: 'The Shawshank Redemption', season: null, episode: null, watched_at: dia(20) },
  { content_id: 'tt0068646', content_type: 'film', title: '', season: null, episode: null, watched_at: 20260110220000 },
  // Episódios e séries não contam.
  { content_id: 'tt0903747', content_type: 'series', title: 'Breaking Bad', season: 1, episode: 1, watched_at: dia(5) },
  { content_id: 'tt0903747', content_type: 'series', title: 'Breaking Bad', season: null, episode: null, watched_at: dia(6) },
];
const progresso = [
  { content_id: 'tt0111161', content_type: 'movie', video_id: 'tt0111161', season: null, episode: null, position: 8500000, duration: 8520000, last_watched: dia(20) },
  // A meio (40 %).
  { content_id: 'tt0133093', content_type: 'movie', video_id: 'tt0133093', season: null, episode: null, position: 0.4 * 2 * H, duration: 2 * H, last_watched: dia(25) },
  // Acima dos 90 % mas desmarcado: nem visto nem a meio.
  { content_id: 'tt0109830', content_type: 'movie', video_id: 'tt0109830', season: null, episode: null, position: 0.95 * 2 * H, duration: 2 * H, last_watched: dia(26) },
  // Um episódio a meio não conta.
  { content_id: 'tt0903747', content_type: 'series', video_id: 'tt0903747:1:2', season: 1, episode: 2, position: 600000, duration: 2800000, last_watched: dia(27) },
];
const biblioteca = [
  { content_id: 'tt0068646', content_type: 'movie', name: 'The Godfather', poster: 'https://exemplo/godfather.jpg', added_at: dia(1) },
];

const itens = bibliotecaDoNuvio({ vistos, progresso, biblioteca });
confere('filmes traduzidos', itens.map((i) => i._id).sort(), ['tt0068646', 'tt0111161', 'tt0133093']);

const { vistos: lidos, porAcabar } = lerBiblioteca(itens);
const porId = Object.fromEntries(lidos.map((f) => [f._id || f.id, f]));
confere('vistos', lidos.map((f) => f.id), ['tt0111161', 'tt0068646']);
confere('data do revisto é a última', porId.tt0111161.quando, dia(20));
confere('data compacta lida', porId.tt0068646.quando, Date.UTC(2026, 0, 10, 22));
confere('nome e capa da biblioteca', [porId.tt0068646.nome, porId.tt0068646.poster], ['The Godfather', 'https://exemplo/godfather.jpg']);
confere('duração vem do progresso', porId.tt0111161.duracao, 8520000);
confere('cada filme conta uma vez', lidos.map((f) => f.vezes), [1, 1]);
confere('sem tempo a dar', lidos.map((f) => f.tempoReal), [0, 0]);
confere('a meio', porAcabar.map((f) => [f.id, Math.round(f.progresso * 100)]), [['tt0133093', 40]]);

const r = resumoBase(lidos, { fuso: 'UTC', agora: Date.UTC(2026, 5, 1) });
confere('resumo', [r.total, r.revistos, r.esteAno, r.desde], [2, 0, 2, dia(1)]);

// Vistos todos de uma vez (por exemplo, importados de outra aplicação): sem data certa.
const lote = Array.from({ length: 4 }, (_, i) => ({
  content_id: `tt100000${i}`, content_type: 'movie', title: `Filme ${i}`, season: null, episode: null, watched_at: dia(8) + i * 1000,
}));
const doLote = lerBiblioteca(bibliotecaDoNuvio({ vistos: lote })).vistos;
confere('lote importado fica sem data', doLote.map((f) => f.quando), [null, null, null, null]);

console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo');
process.exit(falhas ? 1 : 0);
