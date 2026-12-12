export const MAX_UPLOAD_MB = 15;

export const validatePdfFile = (file: File): string | null => {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return `${file.name}: only PDF files are supported.`;
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `${file.name}: larger than ${MAX_UPLOAD_MB} MB.`;
  return null;
};
