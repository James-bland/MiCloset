import { Layers, Shirt } from 'lucide-react';
import type { OutfitItemView } from '../../types/domain';
import './OutfitCollage.css';

interface OutfitCollageProps {
  name: string;
  customImageUrl?: string | null;
  items: OutfitItemView[];
  aspectRatio?: 'square' | 'wide';
}

export function OutfitCollage({
  name,
  customImageUrl,
  items,
  aspectRatio = 'square',
}: OutfitCollageProps) {
  if (customImageUrl) {
    return (
      <div className={`outfit-collage collage-${aspectRatio}`}>
        <img
          src={customImageUrl}
          alt={name}
          className="collage-single-img"
          loading="lazy"
        />
      </div>
    );
  }

  const visible = items.slice(0, 4);
  const extraCount = Math.max(0, items.length - 4);

  if (visible.length === 0) {
    return (
      <div className={`outfit-collage collage-${aspectRatio} collage-empty`}>
        <Layers size={28} />
      </div>
    );
  }

  return (
    <div
      className={`outfit-collage collage-${aspectRatio} collage-count-${visible.length}`}
    >
      {visible.map((item, idx) => (
        <div key={item.link_id || `${item.name}-${idx}`} className="collage-tile">
          {item.image_url ? (
            <img src={item.image_url} alt={item.name} loading="lazy" />
          ) : (
            <div className="collage-tile-fallback">
              <Shirt size={20} />
              <span>{item.name}</span>
            </div>
          )}
          {idx === 3 && extraCount > 0 && (
            <span className="collage-extra-badge">+{extraCount}</span>
          )}
        </div>
      ))}
    </div>
  );
}
