import { useEffect, useState } from 'react';
import { Icon } from './components/Icon';
import { seedIfEmpty } from './db/seed';
import { go, useRoute } from './router';
import { Today } from './screens/Today';
import { Workout } from './screens/Workout';
import { PlanScreen } from './screens/Plan';
import { Progress } from './screens/Progress';
import { History, SessionDetail } from './screens/History';
import { Settings } from './screens/Settings';

const TABS = [
  { path: 'hoje', name: 'hoje', label: 'Hoje', icon: 'today' },
  { path: 'plano', name: 'plano', label: 'Plano', icon: 'plan' },
  { path: 'evolucao', name: 'evolucao', label: 'Evolução', icon: 'progress' },
  { path: 'historico', name: 'historico', label: 'Histórico', icon: 'history' }
] as const;

export function App() {
  const route = useRoute();
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    seedIfEmpty().then(() => setReady(true)).catch(e => setErr(String(e?.message ?? e)));
    // Pede armazenamento persistente para o iOS não apagar os dados por falta de espaço.
    navigator.storage?.persist?.().catch(() => undefined);
  }, []);

  if (err) return <div className="screen"><h1 className="title">Erro ao abrir dados</h1><p className="muted">{err}</p></div>;
  if (!ready) return <div className="screen" />;

  if (route.name === 'treino') return <div className="app"><Workout sessionId={route.id} /></div>;

  const tab = route.name === 'sessao' ? 'historico' : route.name === 'definicoes' ? 'hoje' : route.name;
  return (
    <div className="app">
      {route.name === 'hoje' && <Today />}
      {route.name === 'plano' && <PlanScreen />}
      {route.name === 'evolucao' && <Progress exerciseId={route.exerciseId} />}
      {route.name === 'historico' && <History />}
      {route.name === 'sessao' && <SessionDetail id={route.id} />}
      {route.name === 'definicoes' && <Settings />}
      <nav className="tabs" aria-label="Navegação principal">
        {TABS.map(t => (
          <button key={t.path} className="tab" aria-current={tab === t.name ? 'page' : undefined} onClick={() => go(t.path)}>
            <Icon name={t.icon} />{t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
