/* Uniform 20x20 geometric SVG icons with outline/filled stateful switching */

interface IconProps {
  filled?: boolean;
  size?: number;
}

export function MonitorIcon({ filled = false, size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      {filled ? (
        <>
          <circle cx="10" cy="10" r="2.6" fill="currentColor" />
          <path
            d="M6.3 6.3A5.2 5.2 0 0 0 6.3 13.7M13.7 6.3A5.2 5.2 0 0 1 13.7 13.7M3.8 3.8A8.8 8.8 0 0 0 3.8 16.2M16.2 3.8A8.8 8.8 0 0 1 16.2 16.2"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <circle cx="10" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M6.4 6.4A5.1 5.1 0 0 0 6.4 13.6M13.6 6.4A5.1 5.1 0 0 1 13.6 13.6M3.9 3.9A8.6 8.6 0 0 0 3.9 16.1M16.1 3.9A8.6 8.6 0 0 1 16.1 16.1"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export function UploadIcon({ filled = false, size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      {filled ? (
        <>
          <path d="M10 2.5L5.2 7.3H8.4V13H11.6V7.3H14.8L10 2.5Z" fill="currentColor" />
          <rect x="3" y="14.5" width="14" height="2.5" rx="1" fill="currentColor" />
        </>
      ) : (
        <>
          <path
            d="M10 3.2V12.8M10 3.2L6.2 7M10 3.2L13.8 7"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M3.5 13.5V15.5C3.5 16.05 3.95 16.5 4.5 16.5H15.5C16.05 16.5 16.5 16.05 16.5 15.5V13.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export function HistoryIcon({ filled = false, size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      {filled ? (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M10 2.5C5.86 2.5 2.5 5.86 2.5 10C2.5 14.14 5.86 17.5 10 17.5C14.14 17.5 17.5 14.14 17.5 10C17.5 5.86 14.14 2.5 10 2.5ZM9.25 6C9.25 5.59 9.59 5.25 10 5.25C10.41 5.25 10.75 5.59 10.75 6V9.65L13.28 11.17C13.63 11.38 13.75 11.84 13.54 12.19C13.33 12.54 12.87 12.66 12.52 12.45L9.61 10.7C9.39 10.57 9.25 10.32 9.25 10.06V6Z"
          fill="currentColor"
        />
      ) : (
        <>
          <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M10 6.2V10.2L12.8 11.9"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export function AccountsIcon({ filled = false, size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      {filled ? (
        <>
          <circle cx="7.5" cy="6.5" r="3" fill="currentColor" />
          <path d="M2.5 16C2.5 13.2 4.7 11.2 7.5 11.2C10.3 11.2 12.5 13.2 12.5 16V16.8H2.5V16Z" fill="currentColor" />
          <circle cx="13.8" cy="7.5" r="2.2" fill="currentColor" />
          <path d="M12.8 11.6C15.1 11.9 17.5 13.4 17.5 16V16.8H13.8V16C13.8 14.3 13.4 12.8 12.8 11.6Z" fill="currentColor" />
        </>
      ) : (
        <>
          <circle cx="7.5" cy="6.5" r="2.8" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M2.8 16.2C3.1 13.6 5.1 11.8 7.5 11.8C9.9 11.8 11.9 13.6 12.2 16.2"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle cx="13.8" cy="7.4" r="2" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M13.5 11.8C15.4 12 17 13.5 17.2 15.8"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export function SettingsIcon({ filled = false, size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      {filled ? (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8.4 2.5H11.6L12.1 4.5C12.7 4.7 13.2 5 13.7 5.4L15.7 4.7L17.3 7.5L15.8 8.9C15.9 9.6 15.9 10.4 15.8 11.1L17.3 12.5L15.7 15.3L13.7 14.6C13.2 15 12.7 15.3 12.1 15.5L11.6 17.5H8.4L7.9 15.5C7.3 15.3 6.8 15 6.3 14.6L4.3 15.3L2.7 12.5L4.2 11.1C4.1 10.4 4.1 9.6 4.2 8.9L2.7 7.5L4.3 4.7L6.3 5.4C6.8 5 7.3 4.7 7.9 4.5L8.4 2.5ZM10 12.6C11.44 12.6 12.6 11.44 12.6 10C12.6 8.56 11.44 7.4 10 7.4C8.56 7.4 7.4 8.56 7.4 10C7.4 11.44 8.56 12.6 10 12.6Z"
          fill="currentColor"
        />
      ) : (
        <>
          <circle cx="10" cy="10" r="2.6" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M8.6 3H11.4L11.9 4.8C12.5 5 13 5.3 13.5 5.7L15.3 5.1L16.7 7.5L15.3 8.8C15.4 9.6 15.4 10.4 15.3 11.2L16.7 12.5L15.3 14.9L13.5 14.3C13 14.7 12.5 15 11.9 15.2L11.4 17H8.6L8.1 15.2C7.5 15 7 14.7 6.5 14.3L4.7 14.9L3.3 12.5L4.7 11.2C4.6 10.4 4.6 9.6 4.7 8.8L3.3 7.5L4.7 5.1L6.5 5.7C7 5.3 7.5 5 8.1 4.8L8.6 3Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export function SunMoonIcon({ dark, size = 20 }: { dark: boolean; size?: number }) {
  return dark ? (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="3.6" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M10 2.5V4.2M10 15.8V17.5M2.5 10H4.2M15.8 10H17.5M4.7 4.7L5.9 5.9M14.1 14.1L15.3 15.3M15.3 4.7L14.1 5.9M5.9 14.1L4.7 15.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M15.8 12.4A6.2 6.2 0 0 1 7.6 4.2A6.5 6.5 0 1 0 15.8 12.4Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RefreshIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M16.2 10A6.2 6.2 0 1 1 14.1 5.3M16.2 3.5V6.8H12.9"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ExternalLinkIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M11.5 3.5H16.5V8.5M16.2 3.8L9.5 10.5M14.5 11.5V15.5C14.5 16.05 14.05 16.5 13.5 16.5H4.5C3.95 16.5 3.5 16.05 3.5 15.5V6.5C3.5 5.95 3.95 5.5 4.5 5.5H8.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
