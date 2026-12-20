// Confirma a tradução do histórico do Nuvio para o formato do Stremio
// (bun scripts/testar-nuvio.mjs): datas nos três formatos, episódios e
// séries de fora, filmes a meio, o limiar dos 90 %, as contas que se seguem e
// o Stremio e o Nuvio juntos.
import { bibliotecaDoNuvio, instanteNuvio } from '../public/nuvio.js';
import { lerBiblioteca, juntarContas, resumoBase } from '../public/estatisticas.js';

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

// ——— As duas contas juntas: um filme que está nas duas conta uma vez ———
const doStremio = (id, nome, estado) => ({
  _id: id, type: 'movie', name: nome, _ctime: new Date(dia(1)).toISOString(), removed: false, temp: false,
  state: { timesWatched: 0, lastWatched: null, duration: 0, overallTimeWatched: 0, timeOffset: 0, ...estado },
});
const noStremio = lerBiblioteca([
  // Visto duas vezes no Stremio (pelo tempo a dar); no Nuvio, visto mais tarde.
  doStremio('tt0111161', 'The Shawshank Redemption', { timesWatched: 1, lastWatched: new Date(dia(10)).toISOString(), duration: 8520000, overallTimeWatched: 2 * 8520000 }),
  // Visto no Stremio; no Nuvio ficou a meio.
  doStremio('tt0133093', 'The Matrix', { timesWatched: 1, lastWatched: new Date(dia(12)).toISOString(), duration: 2 * H, overallTimeWatched: 2 * H }),
  // Só no Stremio: um visto e um a meio.
  doStremio('tt0120737', 'The Lord of the Rings', { timesWatched: 1, lastWatched: new Date(dia(14)).toISOString(), duration: 3 * H, overallTimeWatched: 3 * H }),
  doStremio('tt0080684', 'The Empire Strikes Back', { duration: 2 * H, timeOffset: H, lastWatched: new Date(dia(15)).toISOString() }),
  // Um dos filmes importados em lote para o Nuvio, visto a sério no Stremio.
  doStremio('tt1000001', 'Filme 1', { timesWatched: 1, lastWatched: new Date(dia(9)).toISOString(), duration: 2 * H, overallTimeWatched: 2 * H }),
]);
const noNuvio = lerBiblioteca(bibliotecaDoNuvio({ vistos: [...vistos, ...lote], progresso, biblioteca }));
const juntos = juntarContas({ stremio: noStremio, nuvio: noNuvio });
const j = Object.fromEntries(juntos.vistos.map((f) => [f.id, f]));
confere('juntos: cada filme uma vez', juntos.vistos.map((f) => f.id).sort(),
  ['tt0068646', 'tt0111161', 'tt0120737', 'tt0133093', 'tt1000000', 'tt1000001', 'tt1000002', 'tt1000003']);
confere('juntos: onde está cada um', [j.tt0111161.em, j.tt0068646.em, j.tt0120737.em], [['stremio', 'nuvio'], ['nuvio'], ['stremio']]);
confere('juntos: as vezes não se somam', j.tt0111161.vezes, 2);
confere('juntos: a data mais recente', j.tt0111161.quando, dia(20));
confere('juntos: o tempo a dar é o do Stremio', j.tt0111161.tempoReal, 2 * 8520000);
confere('juntos: a data certa ganha à do lote', [j.tt1000001.quando, j.tt1000000.quando], [dia(9), null]);
confere('juntos: visto numa conta não fica a meio', juntos.porAcabar.map((f) => [f.id, f.em]), [['tt0080684', ['stremio']]]);
confere('juntos: nome do filme e não o id', j.tt0133093.nome, 'The Matrix');
confere('juntos: ordem pela data', juntos.vistos.slice(0, 4).map((f) => f.id), ['tt0111161', 'tt0120737', 'tt0133093', 'tt0068646']);

console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo');
process.exit(falhas ? 1 : 0);
