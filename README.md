# MiCloset — Digital Closet V1.0

Clóset digital multiusuario construido como Progressive Web App (PWA) con **React**, **TypeScript**, **Vite**, **Supabase** y despliegue automático en **GitHub Pages**.

## Características principales

- **Sistema multiusuario independiente** con autenticación segura en Supabase y protección por PIN (nunca almacenado en texto plano).
- **Gestión de prendas** con fotografías desde cámara o galería, compresión automática, categorías iniciales y personalizadas, filtros y ordenamiento.
- **Outfits** reutilizables con integridad histórica al modificar o eliminar prendas.
- **Generador inteligente "¿Qué me pongo hoy?"** basado en reglas y puntuación ponderada (Ocasión 30%, Clima 25%, Colores 20%, Disponibilidad/Limpieza 15%, Frecuencia de uso 10%).
- **Registro de uso y control de limpieza** (Limpia, Sucia, En lavandería) con historial de lavados.
- **Dashboard y estadísticas visuales**.
- **PWA responsive** optimizada para iPhone, iPad, Android, Windows y Mac en orientación vertical y horizontal.

## Estructura del proyecto

```text
micloset/
├── .github/workflows/deploy.yml   # Publicación automática en GitHub Pages
├── public/
│   ├── icons/                     # Iconos PWA
│   ├── manifest.webmanifest       # Manifiesto instalable PWA
│   └── sw.js                      # Service Worker
├── supabase/migrations/           # Esquema SQL y políticas RLS (Etapa 3)
└── src/
    ├── components/                # Layout y componentes UI reutilizables
    ├── context/                   # Estado global de sesión y perfil activo
    ├── features/                  # Módulos: auth, dashboard, closet, outfits, generator, usage, stats
    ├── lib/                       # Variables de entorno y cliente Supabase
    ├── styles/                    # Tokens de diseño y estilos globales
    ├── types/                     # Tipado TypeScript del dominio
    └── utils/                     # Constantes y utilidades puras
```

## Requisitos locales

- Node.js 20 LTS o superior
- npm
- Git

## Inicio rápido

```bash
npm install
cp .env.example .env.local
npm run dev
```
