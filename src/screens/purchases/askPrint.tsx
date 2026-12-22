import { trNow } from '@/core/i18n';
import { Button, Col, Txt } from '@/ui/basic';
import { AlertDialog, showDialog } from '@/ui/overlay';

export async function askPrint({ title, lines, onPrint }: { title: string; lines: string[]; onPrint: () => Promise<unknown> }) {
  const ok = await showDialog<boolean>((close) => (
    <AlertDialog title={title} actions={<>
      <Button kind="text" label={trNow('إلغاء', 'Cancel')} onPress={() => close()} />
      <Button dense icon="print" label={trNow('طباعة', 'Print')} onPress={() => close(true)} />
    </>}>
      <Col gap={16}>{lines.map((l) => <Txt key={l}>{l}</Txt>)}</Col>
    </AlertDialog>
  ));
  if (ok) await onPrint();
}
