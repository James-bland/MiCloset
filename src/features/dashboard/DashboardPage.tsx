import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  Layers,
  Shirt,
  Sparkles,
  WashingMachine,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { fetchUserGarments } from '../../services/closetService';
import { fetchUserOutfits } from '../../services/outfitService';
import type { Garment, Outfit } from '../../types/domain';
import './DashboardPage.css';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export function DashboardPage() {
  const { profile, session } = useAuth();
  const [garments, setGarments] = useState<Garment[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const greetingName = profile?.display_name ? `, ${profile.display_name}` : '';

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) return;
    let active = true;
    fetchUserGarments(userId)
      .then(async (list) => {
        if (!active) return;
        setGarments(list);
        const outfitList = await fetchUserOutfits(userId, list);
        if (active) setOutfits(outfitList);
      })
      .catch(() => {
        // Mantiene estado seguro sin bloquear el panel
      });
    return () => {
      active = false;
    };
  }, [session?.user.id]);

  const cleanCount = garments.filter((g) => g.cleanliness_status === 'clean').length;
  const dirtyCount = garments.filter((g) => g.cleanliness_status === 'dirty').length;
  const laundryCount = garments.filter((g) => g.cleanliness_status === 'laundry').length;

  return (
    <div className="dashboard-page">
      <PageHeader
        eyebrow="MiCloset · Panel principal"
        title={`${getGreeting()}${greetingName}`}
        subtitle="Resumen en tiempo real de tus prendas, outfits, estado de limpieza y actividad."
      />

      {/* Acceso destacado al generador de outfits */}
      <section className="generator-banner" aria-label="Generador inteligente">
        <div className="generator-banner-copy">
          <span className="banner-pill">
            <Sparkles size={14} />
            Generador inteligente
          </span>
          <h2>¿Qué me pongo hoy?</h2>
          <p>
            Obtén hasta 5 combinaciones inteligentes según ocasión, clima, armonía de
            colores, limpieza y frecuencia de uso.
          </p>
        </div>
        <Link to="/generator" className="btn btn-primary banner-cta">
          Abrir generador
          <ArrowRight size={16} />
        </Link>
      </section>

      {/* Métricas principales reales */}
      <section className="metrics-grid" aria-label="Resumen del clóset">
        <StatCard
          label="Total de prendas"
          value={garments.length}
          icon={<Shirt size={18} />}
          tone="accent"
        />
        <StatCard
          label="Total de outfits"
          value={outfits.length}
          icon={<Layers size={18} />}
          tone="neutral"
        />
        <StatCard
          label="Prendas limpias"
          value={cleanCount}
          icon={<CheckCircle2 size={18} />}
          tone="clean"
        />
        <StatCard
          label="Prendas sucias"
          value={dirtyCount}
          icon={<Droplets size={18} />}
          tone="dirty"
        />
        <StatCard
          label="En lavandería"
          value={laundryCount}
          icon={<WashingMachine size={18} />}
          tone="laundry"
        />
      </section>

      {/* Bloques de actividad real */}
      <section className="dashboard-sections">
        <div className="dashboard-section-block">
          <div className="section-heading">
            <Flame size={17} />
            <h3>Outfit más utilizado</h3>
          </div>
          <EmptyState
            compact
            icon={<Layers size={22} />}
            title="Sin outfits registrados aún"
            description="Cuando registres tus outfits y sus usos, aquí aparecerá tu combinación favorita."
            action={
              <Link to="/outfits" className="btn btn-subtle btn-sm">
                Ir a Outfits
              </Link>
            }
          />
        </div>

        <div className="dashboard-section-block">
          <div className="section-heading">
            <Shirt size={17} />
            <h3>Prendas más utilizadas</h3>
          </div>
          <EmptyState
            compact
            icon={<Shirt size={22} />}
            title="Tu clóset aún está vacío"
            description="A partir de la Etapa 4 podrás fotografiar y organizar tus prendas por categoría."
            action={
              <Link to="/closet" className="btn btn-subtle btn-sm">
                Explorar Mi clóset
              </Link>
            }
          />
        </div>

        <div className="dashboard-section-block dashboard-section-wide">
          <div className="section-heading">
            <Clock size={17} />
            <h3>Últimos outfits utilizados</h3>
          </div>
          <EmptyState
            compact
            icon={<Clock size={22} />}
            title="Aún no hay historial de uso"
            description="Cada vez que marques un outfit como usado, el historial cronológico y la limpieza se actualizarán aquí."
            action={
              <Link to="/registro" className="btn btn-subtle btn-sm">
                Ver Registro
              </Link>
            }
          />
        </div>
      </section>
    </div>
  );
}
