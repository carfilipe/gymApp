import { useEffect, useState } from 'react';
import { Icon } from './components/Icon';
import { ToastHost } from './components/Toast';
import { seedLibrary } from './db/seed';
import { go, useRoute } from './router';
import { Today } from './screens/Today';
import { Workout } from './screens/Workout';
import { PlanScreen } from './screens/Plan';
import { Progress } from './screens/Progress';
import { History, SessionDetail } from './screens/History';
import { Settings } from './screens/Settings';
import { ExerciseDetail, Exercises } from './screens/Exercises';
import { Generator } from './screens/Generator';

const TABS = [
  { path: 'hoje', label: 'Hoje', icon: 'today' },
  { path: 'plano', label: 'Plano', icon: 'plan' },
  { path: 'exercicios', label: 'Exercícios', icon: 'library' },
  { path: 'evolucao', label: 'Evolução', icon: 'progress' },
  { path: 'historico', label: 'Histórico', icon: 'history' }
] as const;

const TAB_OF: Record<string, string> = { sessao: 'historico', definicoes: 'hoje', exercicio: 'exercicios', gerador: 'plano' };

export function App() {
  const route = useRoute();
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    seedLibrary().then(() => setReady(true)).catch(e => setErr(String(e?.message ?? e)));
    // Pede armazenamento persistente para o iOS não apagar os dados por falta de espaço.
    navigator.storage?.persist?.().catch(() => undefined);
  }, []);

  if (err) return <main className="screen"><h1 className="title">Erro ao abrir dados</h1><p className="muted">{err}</p></main>;
  if (!ready) return <main className="screen" />;

  if (route.name === 'treino') return <div className="app"><Workout sessionId={route.id} /><ToastHost /></div>;

  const tab = TAB_OF[route.name] ?? route.name;
  return (
    <div className="app">
      {route.name === 'hoje' && <Today />}
      {route.name === 'plano' && <PlanScreen />}
      {route.name === 'exercicios' && <Exercises />}
      {route.name === 'exercicio' && <ExerciseDetail id={route.id} />}
      {route.name === 'evolucao' && <Progress exerciseId={route.exerciseId} />}
      {route.name === 'historico' && <History />}
      {route.name === 'sessao' && <SessionDetail id={route.id} />}
      {route.name === 'definicoes' && <Settings />}
      {route.name === 'gerador' && <Generator />}
      <nav className="tabs" aria-label="Navegação principal">
        {TABS.map(t => (
          <button key={t.path} className="tab" aria-current={tab === t.path ? 'page' : undefined} onClick={() => go(t.path)}>
            <Icon name={t.icon} />{t.label}
          </button>
        ))}
      </nav>
      <ToastHost />
    </div>
  );
}
