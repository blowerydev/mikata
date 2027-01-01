import type { MikataBaseProps, ClassNamesInput, MikataContent } from '../../types';

export type DropzoneParts = 'root' | 'inner' | 'icon' | 'title' | 'description';
export type DropzoneErrorCode = 'file-invalid-type' | 'file-too-large' | 'too-many-files';

export interface FileRejection {
  file: File;
  errors: DropzoneErrorCode[];
}

export interface DropzoneProps extends MikataBaseProps {
  /** Called with files that passed validation */
  onDrop: (files: File[]) => void;
  /** Called with files rejected by `accept`, `maxSize`, or `maxFiles` */
  onReject?: (rejections: FileRejection[]) => void;
  /** Accepted MIME types or file extensions (e.g. ['image/*', '.pdf']) */
  accept?: string[];
  /** Maximum file size in bytes */
  maxSize?: number;
  /** Maximum number of files allowed per drop */
  maxFiles?: number;
  /** Allow selecting/dropping multiple files (default: true) */
  multiple?: boolean;
  /** Disable drag-and-drop and click selection */
  disabled?: boolean;
  /** Show loading state and block interactions */
  loading?: boolean;
  /** Default prompt title (when `children` is omitted) */
  title?: string;
  /** Default helper description (when `children` is omitted) */
  description?: string;
  /** Accessible label for the dropzone button surface */
  'aria-label'?: string;
  /** Optional custom content replacing default icon/title/description */
  children?: MikataContent;
  classNames?: ClassNamesInput<DropzoneParts>;
}
