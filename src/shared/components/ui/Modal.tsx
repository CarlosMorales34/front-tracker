'use client';

import { ButtonHTMLAttributes, ReactNode, createContext, useContext, useEffect, useState } from 'react';
import { CloseIcon } from '../icons/icons';
import styles from './ui.module.css';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  // Guards in-progress edits: a backdrop tap is ignored and closing asks first.
  // Left out, any input inside the window counts as an edit. Pass it when that
  // is wrong (saves on close or in place) or when buttons also edit.
  hasUnsavedChanges?: boolean;
}

// Coincide con --duration-modal en globals.css: retrasa el unmount real para
// que la salida (fade + scale) alcance a reproducirse antes de que React
// quite el componente del DOM.
const CLOSE_ANIMATION_MS = 250;

const RequestCloseContext = createContext<() => void>(() => {});

// A "Cancelar" or "Cerrar" button that closes like the X, asking first if needed.
export function ModalCancelButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const requestClose = useContext(RequestCloseContext);
  return <button type="button" {...props} onClick={requestClose} />;
}

// Modal genérico reusado por todos los módulos con datos (Actividades,
// Finanzas, Gastos, Peso, Registro semanal) -- antes vivía duplicado dentro
// de features/activities, se movió acá cuando el segundo módulo lo necesitó.
export function Modal({ title, onClose, children, hasUnsavedChanges }: ModalProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [hasInput, setHasInput] = useState(false);
  const isDirty = hasUnsavedChanges ?? hasInput;

  useEffect(() => {
    const raf = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleClose = () => {
    if (isDirty && !window.confirm('Tienes cambios sin guardar. ¿Quieres descartarlos?')) return;
    setIsVisible(false);
    setTimeout(onClose, CLOSE_ANIMATION_MS);
  };

  return (
    <div className={styles.modalBackdrop} data-visible={isVisible} onClick={isDirty ? undefined : handleClose}>
      <div
        className={styles.modalCard}
        data-visible={isVisible}
        onClick={(event) => event.stopPropagation()}
        onChange={() => setHasInput(true)}
      >
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>{title}</h2>
          <button type="button" className={styles.modalCloseButton} onClick={handleClose} aria-label="Cerrar">
            <CloseIcon />
          </button>
        </div>
        <RequestCloseContext.Provider value={handleClose}>{children}</RequestCloseContext.Provider>
      </div>
    </div>
  );
}
