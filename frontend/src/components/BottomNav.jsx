import React from 'react';
import { Package, Plus, Coffee, User } from 'lucide-react';
import { QuickAiIcon } from './icons/CoffeeIcons';

// V5: four destinations in a floating glass bar; "Nuevo café" is a floating action
// on the inventory, where new batches are added.
const NAV_ITEMS = [
  { id: 'inventory', label: 'Mis cafés', icon: Package },
  { id: 'quick_brew', label: 'Preparar', icon: QuickAiIcon },
  { id: 'brews', label: 'Historial', icon: Coffee },
  { id: 'settings', label: 'Perfil', icon: User },
];

export default function BottomNav({ currentView, setCurrentView, canCreate = true }) {
  const here = NAV_ITEMS.findIndex(({ id }) => id === (['detail', 'creator'].includes(currentView) ? 'inventory' : currentView));
  const showFab = currentView === 'inventory' && canCreate;

  return (
    <>
      {showFab && (
        <button
          type="button"
          className="bt-fab"
          aria-label="Registrar nuevo café"
          onClick={() => setCurrentView('creator')}
        >
          <Plus size={24} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}
      <nav className="bt-nav" aria-label="Navegación principal">
        {here >= 0 && <span className="bt-nav-pill" style={{ '--at': here }} aria-hidden="true" />}
        {NAV_ITEMS.map(({ id, label, icon: Icon }, i) => {
          const isActive = i === here;
          return (
            <button
              key={id}
              type="button"
              className={`bt-nav-btn${isActive ? ' is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => setCurrentView(id)}
            >
              <Icon size={20} strokeWidth={isActive ? 2.2 : 1.9} aria-hidden="true" />
              <span className="bt-nav-label">{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
