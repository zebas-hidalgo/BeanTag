import React, { useEffect, useState } from 'react';
import TagoCompanion from './TagoCompanion';
import { apiUrl } from '../utils/api';
import { computeBrewStreak } from '../utils/brewStreak';
import { getHostGreeting, readLastTaste } from '../utils/hostCompanion';

// SQLite dates come as UTC without saying so
const toTime = (raw) => new Date(/^\d{4}-\d{2}-\d{2} /.test(raw || '') ? `${raw.replace(' ', 'T')}Z` : raw).getTime() || null;

/** What the host knows: the last rated cup (this device) and the history of whoever is signed in. */
function useHostFacts(userId) {
  const [lastTaste, setLastTaste] = useState(readLastTaste);
  const [history, setHistory] = useState({});

  useEffect(() => {
    let alive = true;
    const load = () => {
      setLastTaste(readLastTaste());
      const token = localStorage.getItem('beantag-token');
      if (!userId || !token) { setHistory({}); return; }
      fetch(apiUrl('api/recipes'), { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => (res.ok ? res.json() : null))
        .then((list) => {
          if (alive && Array.isArray(list)) setHistory({ stats: computeBrewStreak(list), lastBrewAt: toTime(list[0]?.created_at) });
        })
        .catch(() => { /* offline: the greeting just says less */ });
    };
    load();
    window.addEventListener('beantag-streak-updated', load);
    return () => {
      alive = false;
      window.removeEventListener('beantag-streak-updated', load);
    };
  }, [userId]);

  return { lastTaste, ...history };
}

/** The companion receiving the person in "Preparar". A tap gives a tip for the chosen method. */
export default function CompanionHost({ companion, method, methodLabel, fallback, loading, ready, tip, onTap, userId }) {
  const facts = useHostFacts(userId);
  const greeting = getHostGreeting({ companionId: companion.id, method, ...facts });

  let title = greeting.title;
  let line = greeting.line || fallback;
  let mood = 'hello';
  if (loading) {
    title = companion.getLoadingLine({ method: methodLabel });
    line = 'Calculando temperatura, agua y clicks exactos para tu extracción.';
    mood = 'thinking';
  } else if (ready) {
    title = `¡Receta lista para ${methodLabel}!`;
    line = companion.getReadyLine({ method: methodLabel });
    mood = 'happy';
  } else if (tip) {
    title = `Tip para ${methodLabel}`;
    line = tip;
    mood = 'happy';
  }

  return (
    <div className="bt-host">
      <div className="bt-host-say">
        <div key={title + line} className="bt-host-text">
          <p className="bt-host-title">{title}</p>
          <p className="bt-host-line">{line}</p>
        </div>
        {!loading && <p className="bt-host-hint">Toca a {companion.name} para {tip && !ready ? 'otro tip' : 'un tip'}</p>}
      </div>
      <TagoCompanion
        companionId={companion.id}
        mood={mood}
        size={148}
        label={`${companion.name}, ${companion.trait.toLowerCase()}. Toca para un tip`}
        onClick={onTap}
      />
    </div>
  );
}
