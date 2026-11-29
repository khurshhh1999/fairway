import type { GameState } from '../game/types';
import { totalScore } from '../game/engine';

export default function Scorecard({ state, you = 0 }: { state: GameState; you?: number }) {
  const holes = Array.from({ length: state.config.holes }, (_, i) => i + 1);
  const totals = state.players.map(totalScore);
  const best = Math.min(...totals);
  const anyPlayed = state.players[0].holeScores.length > 0;
  return (
    <section className="card-score paper" aria-label="Scorecard">
      <div className="log-head mono">SCORECARD</div>
      <div className="card-score-scroll">
        <table>
          <thead>
            <tr><th>Hole</th>{holes.map((h) => <th key={h} className={h === state.hole ? 'cur' : ''}>{h}</th>)}<th>Tot</th></tr>
          </thead>
          <tbody>
            {state.players.map((p, i) => (
              <tr key={p.id} className={i === you ? 'me' : ''}>
                <th>{i === you ? 'You' : p.name}</th>
                {holes.map((h) => <td key={h} className={h === state.hole ? 'cur' : ''}>{p.holeScores[h - 1] ?? ''}</td>)}
                <td className={anyPlayed && totals[i] === best ? 'lead' : ''}>{anyPlayed ? totals[i] : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
