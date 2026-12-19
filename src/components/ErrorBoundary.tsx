import { Component, type ReactNode } from 'react';
import { exportBackup } from '../db/db';
import { saveFile } from '../lib/saveFile';

/**
 * Apanha erros de render: em vez de um ecrã em branco, mostra o erro, deixa exportar os dados
 * (o mais importante: os treinos não se perdem) e recarregar.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null; saved: string }> {
  state = { error: null as Error | null, saved: '' };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.warn('Forja: erro no ecrã', error); }

  private exportData = async () => {
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      await saveFile(`forja-backup-${stamp}.json`, 'application/json', JSON.stringify(await exportBackup()));
      this.setState({ saved: 'Backup criado.' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') this.setState({ saved: `Não foi possível exportar: ${(e as Error).message}` });
    }
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="screen" role="alert">
        <h1 className="title">Algo correu mal</h1>
        <span className="text-2">Os teus treinos estão guardados neste iPhone. Podes exportar um backup agora e depois recarregar a app.</span>
        <span className="muted small" style={{ wordBreak: 'break-word' }}>{this.state.error.message}</span>
        <button className="btn primary" onClick={this.exportData}>Exportar backup (JSON)</button>
        <button className="btn" onClick={() => { location.hash = '#/hoje'; location.reload(); }}>Recarregar a app</button>
        {this.state.saved && <span className="small">{this.state.saved}</span>}
      </main>
    );
  }
}
