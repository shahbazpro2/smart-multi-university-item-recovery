import React from 'react';
import { WebView } from 'react-native-webview';

export default function LeafletMapView({ html, onSelectItem }) {
  const handleMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data?.type === 'selectItem' && data.id && onSelectItem) {
        onSelectItem(data.id);
      }
    } catch (e) {}
  };

  return (
    <WebView
      originWhitelist={['*']}
      source={{ html }}
      onMessage={handleMessage}
      javaScriptEnabled
      domStorageEnabled
      style={{ flex: 1, width: '100%', height: '100%' }}
    />
  );
}
