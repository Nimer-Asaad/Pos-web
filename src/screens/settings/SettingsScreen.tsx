import { Fragment, type ReactNode } from 'react';
import { ScrollView } from 'react-native';

import { signOut } from '@/app/session';
import { useT } from '@/core/i18n';
import { recoveryCode, useSettings, type Lang, type ThemeMode } from '@/core/settings';
import { useTheme } from '@/core/theme';
import { hasServer as cloud } from '@/data/api';
import { db } from '@/data/db';
import { addSamples } from '@/data/seed';
import type { Tx } from '@/data/store';
import { M } from '@/design/tokens';
import { clearData } from '@/domain/inventory';
import { AppCard, Col, Divider, Icon, ListItem, Screen, Spinner, Txt, type IconName } from '@/ui/basic';
import { RadioTile, SwitchTile } from '@/ui/forms';
import { AlertDialog, confirmDialog, showDialog, snack } from '@/ui/overlay';
import { changeCostPassword, recoverCostPassword } from './costPassword';

type Item = { icon: IconName; color?: string; title: string; subtitle: string; onPress?: () => void };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <Col gap={16}><Txt v="mTitleLarge">{title}</Txt>{children}</Col>;
}

function Items({ items }: { items: Item[] }) {
  const theme = useTheme();
  const { isAr } = useT();
  return (
    <AppCard>
      {items.map((x, i) => (
        <Fragment key={x.title}>
          {i ? <Divider /> : null}
          <ListItem title={x.title} subtitle={x.subtitle} onPress={x.onPress} style={{ opacity: x.onPress || x.icon === 'security_rounded' ? 1 : 0.5 }}
            leading={<Icon name={x.icon} color={x.color ?? theme.sub} />}
            trailing={x.onPress ? <Icon name={isAr ? 'chevron_left' : 'chevron_right'} color={theme.sub} /> : null} />
        </Fragment>
      ))}
    </AppCard>
  );
}

export function SettingsScreen() {
  const { t, tr } = useT();
  const { lang, themeMode, setLang, setThemeMode } = useSettings();

  /** Runs one change behind a "please wait" box and says how it went. */
  const work = async <R,>(title: string, job: (tx: Tx) => R, done: (r: R) => string, failed: string) => {
    let close = () => {};
    void showDialog((c) => {
      close = () => c();
      return <AlertDialog title={title}><Col gap={20} style={{ alignItems: 'center' }}><Spinner /><Txt>{tr('انتظر قليلاً...', 'Please wait...')}</Txt></Col></AlertDialog>;
    }, { dismissible: false });
    try {
      const result = await db.tx(job);
      snack(done(result), { color: M.green[500] });
    } catch (e) {
      snack(`${failed}: ${String(e)}`, { color: M.red[500] });
    } finally {
      close();
    }
  };

  const clearCloud = async () => {
    const ok = await confirmDialog({
      title: tr('تحذير!', 'Warning!'), color: M.orange[500], confirm: tr('حذف', 'Delete'),
      message: tr('هل أنت متأكد من حذف جميع البيانات من السيرفر؟\nهذا الإجراء لا يمكن التراجع عنه!', 'Are you sure you want to delete all data from the server?\nThis action cannot be undone!'),
    });
    if (ok) await work(tr('جاري حذف البيانات...', 'Clearing Data...'), clearData, (r) => tr(`تم حذف ${r.rows} سجل من ${r.tables} جدول`, `Deleted ${r.rows} rows from ${r.tables} tables`), tr('فشل الحذف', 'Delete failed'));
  };

  const clearLocal = async () => {
    const ok = await confirmDialog({
      title: tr('تحذير خطير!', 'Critical Warning!'), color: M.red[500], confirm: tr('حذف نهائياً', 'Delete Permanently'),
      message: tr('هل أنت متأكد من حذف جميع البيانات المحلية؟\nسيتم فقدان كل شيء إذا لم تقم برفع البيانات للسحابة!\nهذا الإجراء لا يمكن التراجع عنه!', "Are you sure you want to delete all local data?\nEverything will be lost if you haven't uploaded to cloud!\nThis action cannot be undone!"),
    });
    if (ok) await work(tr('جاري حذف البيانات المحلية...', 'Clearing Local Data...'), clearData, () => tr('تم حذف جميع البيانات المحلية بنجاح', 'All local data cleared successfully'), tr('فشل الحذف', 'Delete failed'));
  };

  const samples = async () => {
    const ok = await confirmDialog({ title: tr('إضافة البيانات التجريبية', 'Add Sample Data'), message: tr('هل تريد إضافة بيانات تجريبية للاختبار؟', 'Do you want to add sample data for testing?'), confirm: tr('إضافة', 'Add') });
    if (ok) await work(tr('جاري إضافة البيانات...', 'Adding Sample Data...'), addSamples, () => tr('تم إضافة البيانات التجريبية بنجاح', 'Sample data added successfully'), tr('فشل الإضافة', 'Add failed'));
  };

  const recover = () => recoverCostPassword({
    title: tr('استعادة كلمة المرور', 'Recover Password'), hint: '0000', confirm: tr('استعادة', 'Recover'),
    done: tr('تمت الاستعادة وتحديث كلمة المرور', 'Password recovered and updated'),
    refused: tr('رمز الاستعادة غير صحيح أو كلمة المرور فارغة', 'Invalid recovery code or empty password'),
  });

  const radios = <V extends string>(options: [V, string][], value: V, onChange: (v: V) => void) => (
    <AppCard>{options.map(([v, label], i) => <Fragment key={v}>{i ? <Divider /> : null}<RadioTile title={label} selected={v === value} onPress={() => onChange(v)} /></Fragment>)}</AppCard>
  );

  return (
    <Screen title={t('settings')}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 1000, alignSelf: 'center', padding: 24, gap: 32 }}>
        <Section title={t('language')}>{radios<Lang>([['ar', t('arabic')], ['en', t('english')]], lang, setLang)}</Section>
        <Section title={t('theme')}>{radios<ThemeMode>([['light', t('lightMode')], ['dark', t('darkMode')], ['system', t('systemMode')]], themeMode, setThemeMode)}</Section>
        <Section title={tr('حماية التكلفة', 'Cost Protection')}>
          <Items items={[
            { icon: 'password_rounded', title: tr('تغيير كلمة مرور إظهار التكلفة', 'Change Cost Visibility Password'), subtitle: tr('تُستخدم في شاشة المخزون لعرض عمود التكلفة', 'Used in Inventory screen to unlock cost column'), onPress: () => void changeCostPassword() },
            { icon: 'lock_reset_rounded', title: tr('استعادة كلمة المرور برمز الاستعادة', 'Recover Password with Recovery Code'), subtitle: tr('استخدمه إذا نسيت كلمة المرور الحالية', 'Use this if you forgot the current password'), onPress: () => void recover() },
            { icon: 'security_rounded', title: tr('رمز الاستعادة', 'Recovery Code'), subtitle: tr(`استخدم هذا الرمز عند نسيان كلمة المرور: ${recoveryCode}`, `Use this code if you forget the password: ${recoveryCode}`) },
          ]} />
        </Section>
        {/* A web page cannot choose a folder on the computer, so this only says where the data is. */}
        <Section title={tr('قاعدة البيانات المحلية', 'Local Database')}>
          <Items items={[{ icon: 'folder_open_rounded', title: tr('مكان حفظ البيانات', 'Data Storage'), subtitle: cloud ? tr('محفوظة على سيرفر المحل', "Kept on the shop's server") : tr('محفوظة داخل هذا المتصفح على هذا الجهاز فقط', 'Kept in this browser on this computer only') }]} />
        </Section>
        <Section title={tr('مزامنة السحابة', 'Cloud Synchronization')}>
          <AppCard>
            <SwitchTile title={tr('مزامنة تلقائية', 'Auto-Sync')} value={cloud} trailing={<Icon name="sync_rounded" color={cloud ? M.green[500] : M.grey[500]} />}
              subtitle={cloud ? tr('مزامنة فورية مع السيرفر بعد كل تغيير', 'Real-time sync with the server after every change') : tr('غير متاح - البرنامج شغال على هذا الجهاز فقط', 'Not available - running on this computer only')} />
          </AppCard>
          {/* The data is in one place, the cloud or this browser, so only that one can be cleared. */}
          <Items items={[
            { icon: 'cloud_off_rounded', color: M.orange[500], title: tr('حذف بيانات السيرفر', 'Clear Server Data'), subtitle: tr('مسح جميع البيانات من قاعدة البيانات السحابية', 'Delete all data from cloud database'), onPress: cloud ? () => void clearCloud() : undefined },
            { icon: 'delete_forever_rounded', color: M.red[500], title: tr('حذف البيانات المحلية', 'Clear Local Data'), subtitle: tr('مسح جميع البيانات من التطبيق المحلي', 'Delete all data from local database'), onPress: cloud ? undefined : () => void clearLocal() },
            { icon: 'backup_rounded', color: M.green[500], title: tr('إضافة بيانات تجريبية', 'Seed Sample Data'), subtitle: tr('إضافة البيانات الأولية للاختبار', 'Add initial sample data for testing'), onPress: () => void samples() },
          ]} />
        </Section>
        {cloud ? (
          <Section title={tr('الحساب', 'Account')}>
            <Items items={[{ icon: 'logout', title: tr('تسجيل الخروج', 'Sign out'), subtitle: tr('من هذا الجهاز فقط', 'On this device only'), onPress: () => void signOut().catch(() => snack(tr('تعذر الاتصال. حاول مرة ثانية.', 'Could not connect. Try again.'), { color: M.red[500] })) }]} />
          </Section>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
