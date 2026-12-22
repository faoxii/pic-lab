import { Component } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// Écran de secours : un message et deux boutons plutôt qu'une page vide
class Secours extends Component {
  state = { e: null };
  static getDerivedStateFromError(e) { return { e }; }
  reset() {
    if (!window.confirm('Effacer tes programmes, ton câblage et tes notes enregistrés dans ce navigateur ? C\'est définitif.')) return;
    try { Object.keys(localStorage).filter(k => k.startsWith('piclab3d.')).forEach(k => localStorage.removeItem(k)); } catch { /* stockage bloqué */ }
    location.reload();
  }
  render() {
    const { e } = this.state; if (!e) return this.props.children;
    return <div className="secours"><h1>PIC Lab n'a pas pu s'afficher</h1><p>Recharge d'abord la page. Si ça recommence, tes données enregistrées sont peut-être abîmées : tu peux les effacer.</p>
      <div className="row"><button className="btn navy" onClick={() => location.reload()}>Recharger</button><button className="btn ghost" onClick={() => this.reset()}>Effacer mes données</button></div><pre>{String(e?.message || e)}</pre></div>;
  }
}
createRoot(document.getElementById('root')).render(<Secours><App /></Secours>);
