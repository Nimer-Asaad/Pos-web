import { Cairo_400Regular, Cairo_700Bold } from '@expo-google-fonts/cairo';
import { Asset } from 'expo-asset';
import { useMemo, useRef } from 'react';

import { useT } from '@/core/i18n';
import { Button, IconButton, Row } from '@/ui/basic';
import { ResponsiveDialog, showDialog } from '@/ui/overlay';
import { page } from './receipts';

const url = (font: number) => new URL(Asset.fromModule(font).uri, window.location.href).href;

function Preview({ body, close }: { body: string; close: () => void }) {
  const { tr, t } = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const html = useMemo(() => page(body, { regular: url(Cairo_400Regular), bold: url(Cairo_700Bold) }), [body]);
  const print = async () => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    await win.document.fonts.ready;
    win.focus();
    win.print();
  };
  return (
    <ResponsiveDialog>
      <Row gap={8} style={{ padding: 8, justifyContent: 'space-between' }}>
        <Button testID="print-now" dense icon="print" label={t('print')} onPress={() => void print()} />
        <IconButton icon="close" label={tr('إغلاق', 'Close')} onPress={close} />
      </Row>
      <iframe ref={frame} title={t('print')} srcDoc={html} style={{ flex: 1, border: 0, width: '100%', backgroundColor: '#9e9e9e' }} />
    </ResponsiveDialog>
  );
}

export async function preview(body: string): Promise<void> {
  await showDialog((close) => <Preview body={body} close={() => close()} />);
}
