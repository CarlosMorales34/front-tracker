'use client';

import { ChangeEvent, useRef, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import dashboardStyles from '../../dashboard/components/dashboard.module.css';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { getTodayIso } from '../../../shared/lib/week';
import { dataTransferApi } from '../services/data-transfer.api';
import { exportFileName, importSummary, readImportFile } from '../utils/data-file';

const NO_CONNECTION = 'Sin conexión. Inténtalo cuando vuelva la red.';

function download(data: object, fileName: string): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function DataTransferSection() {
  const { accessToken } = useAuth();
  const confirm = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; failed?: boolean } | null>(null);

  const run = async (working: string, task: () => Promise<string>) => {
    setIsBusy(true);
    setStatus({ text: working });
    try {
      setStatus({ text: await task() });
    } catch (error) {
      // fetch() rejects with a TypeError when the server cannot be reached.
      const text = error instanceof TypeError ? NO_CONNECTION : error instanceof Error ? error.message : 'No se pudo completar.';
      setStatus({ text, failed: true });
    } finally {
      setIsBusy(false);
    }
  };

  const exportData = () =>
    run('Preparando tus datos…', async () => {
      download(await dataTransferApi.export(accessToken!), exportFileName(getTodayIso()));
      return 'Archivo descargado. Guárdalo en un lugar seguro: contiene toda tu información.';
    });

  const importData = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So choosing the same file again fires the event.
    event.target.value = '';
    if (!file) return;
    const confirmed = await confirm({
      title: 'Importar datos',
      message: `Se agregará a tu cuenta lo que te falte de "${file.name}". No se borra ni se cambia nada, y no se mueven los saldos de tu cartera ni de tus tarjetas.`,
      confirmLabel: 'Importar',
    });
    if (!confirmed) return;
    await run('Importando…', async () => importSummary(await dataTransferApi.import(await readImportFile(file), accessToken!)));
  };

  return (
    <section className={dashboardStyles.card}>
      <p className={dashboardStyles.cardLabel}>Tus datos</p>
      <p className={dashboardStyles.cardNote} style={{ marginBottom: '0.7rem' }}>
        Descarga todo lo que has registrado en un archivo, o recupera desde uno lo que te falte.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
        <button type="button" className={uiStyles.outlineButton} onClick={exportData} disabled={isBusy || !accessToken}>
          Exportar mis datos
        </button>
        <button
          type="button"
          className={uiStyles.outlineButton}
          onClick={() => fileInput.current?.click()}
          disabled={isBusy || !accessToken}
        >
          Importar archivo
        </button>
        <input ref={fileInput} type="file" accept="application/json,.json" onChange={importData} hidden />
      </div>
      {status && (
        <p
          className={dashboardStyles.cardNote}
          role={status.failed ? 'alert' : 'status'}
          style={{ marginTop: '0.6rem', overflowWrap: 'anywhere', ...(status.failed ? { color: 'var(--color-danger)' } : {}) }}
        >
          {status.text}
        </p>
      )}
    </section>
  );
}
