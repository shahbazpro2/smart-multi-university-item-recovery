import React, { useEffect } from 'react';

export default function LeafletMapView({ html, onSelectItem }) {
  useEffect(() => {
    const onWebMsg = (event) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data?.type === 'selectItem' && data.id && onSelectItem) {
          onSelectItem(data.id);
        }
      } catch (e) {}
    };
    window.addEventListener('message', onWebMsg);
    return () => window.removeEventListener('message', onWebMsg);
  }, [onSelectItem]);

  return (
    <iframe
      title="Campus & City Interactive Map"
      srcDoc={html}
      style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
    />
  );
}
