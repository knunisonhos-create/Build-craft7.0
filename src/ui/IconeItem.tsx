import type { TipoItemId } from '../jogo/inventarioLogica';

interface IconeItemProps {
  itemId: TipoItemId;
  className?: string;
}

export function IconeItem({ itemId, className = 'h-7 w-7' }: IconeItemProps) {
  switch (itemId) {
    case 'pao':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M4 15c0-4.2 3.2-7 8-7s8 2.8 8 7c0 1.8-1.4 3-3.2 3H7.2C5.4 18 4 16.8 4 15Z"
            fill="#d89b48"
            stroke="#5a3312"
            strokeWidth="1.6"
          />
          <path d="M7.5 11.2c1.2-.9 2.4-.9 3.6 0M12.9 11.2c1.2-.9 2.4-.9 3.6 0" stroke="#7a4518" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <path d="M6.8 14.3h10.4" stroke="#f2cb80" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    case 'semente':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <ellipse cx="9" cy="14" rx="2.6" ry="3.8" transform="rotate(-18 9 14)" fill="#b2c96c" stroke="#47561f" strokeWidth="1.3" />
          <ellipse cx="15" cy="11" rx="2.4" ry="3.5" transform="rotate(20 15 11)" fill="#96b34f" stroke="#3f4e1a" strokeWidth="1.3" />
        </svg>
      );
    case 'fibra_grama':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M7 19c0-5 2-10 4-13M12 19c0-6 .5-11 2-14M16 19c.5-4.5 1-8-1.5-11" stroke="#6fa44c" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M6.5 13.5h11" stroke="#c89f5c" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'muda_arvore':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M12 20v-8" stroke="#7c5230" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M12 13c-3.5-.5-5.5-2.8-5.5-6 3.2 0 5.5 1.8 5.5 5Z" fill="#64a846" stroke="#2f5a20" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M12 12c3.5-.5 5.5-2.8 5.5-6-3.2 0-5.5 1.8-5.5 5Z" fill="#7fc157" stroke="#2f5a20" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M9.5 20h5" stroke="#8a603a" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'adaga':
    case 'adaga_ferro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M18 5 10.5 12.5 12 14 19.5 6.5 18 5Z" fill="#cbd5e1" stroke="#334155" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M8.5 11.5 13 16" stroke="#8a5a32" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M6 18 10 14" stroke="#5b3719" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'espada':
    case 'espada_ferro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M19.5 4 9.5 14l1.5 1.5L21 5.5 19.5 4Z" fill="#e2e8f0" stroke="#334155" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M7 11.5 12.5 17" stroke="#64748b" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M4.8 19.2 9.5 14.5" stroke="#5b3719" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'machado_pedra':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M6 19 16.5 7.5" stroke="#7c5230" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M11 6.5c3-1.2 6.8-.5 8.2 2.4-2.1 2-4.8 2.8-7.4 2.2L11 6.5Z" fill="#949691" stroke="#3f413d" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M11.6 9.8 14.8 12" stroke="#b6a94c" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'martelo_pedra':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M6 19 15 10" stroke="#7c5230" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="11.2" y="4.5" width="7.2" height="5" rx="1" transform="rotate(45 14.8 7)" fill="#8c8f92" stroke="#373a3f" strokeWidth="1.3" />
          <path d="M12.2 10.6 14 12.4" stroke="#b6a94c" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'martelo_ferro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M5.5 19.5 14.5 10.5" stroke="#644024" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="10.2" y="3.8" width="9.2" height="6.2" rx="1" transform="rotate(45 14.8 6.9)" fill="#aeb8c4" stroke="#2c3540" strokeWidth="1.4" />
          <path d="M11.8 6.2 17.5 11.9" stroke="#e2e8f0" strokeWidth="1.1" opacity="0.7" />
        </svg>
      );
    case 'foice_ferro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M7.5 19 12.5 11.5" stroke="#7c5230" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M12.5 11.5C14.8 7.5 12 4.8 6.8 6.2c2.2 1.1 3.7 2.5 4.1 4.6" fill="#cbd5e1" stroke="#334155" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case 'lanca_madeira':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M4.5 19.5 16.5 7.5" stroke="#855a34" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M15.5 8.5 20 4l-4.5 1.8-1.2 1.5 1.2 1.2Z" fill="#c9a16b" stroke="#4d321c" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'lanca_militar':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M4.5 19.5 15.8 8.2" stroke="#7d5330" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="14.5" cy="9.5" r="1.4" fill="#c9352f" />
          <path d="M14.8 9.2 20.5 3.5l-6.2 2.4L14.8 9.2Z" fill="#cbd5e1" stroke="#334155" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'arco_simples':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M8 5c7.5 2.5 7.5 11.5 0 14" stroke="#9e6b38" strokeWidth="2.3" strokeLinecap="round" fill="none" />
          <path d="M8 5v14" stroke="#e5e0d5" strokeWidth="1.1" />
          <path d="M6.5 12h12" stroke="#8a5d32" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M16.5 10.2 19.2 12l-2.7 1.8" fill="#c89e68" stroke="#5b3a1d" strokeWidth="0.9" strokeLinejoin="round" />
        </svg>
      );
    case 'arco_ferro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M7.5 4.5c8.2 2.5 8.2 12.5 0 15" stroke="#784b26" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <path d="M7.5 4.5v15" stroke="#e2e8f0" strokeWidth="1.1" />
          <path d="M6 12h12.5" stroke="#7a512a" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M16 9.8 19.8 12 16 14.2Z" fill="#cbd5e1" stroke="#334155" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      );
    case 'elmo_couro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M5.5 14.5a6.5 6.5 0 0 1 13 0v3h-3v-2.2H8.5v2.2h-3v-3Z" fill="#9c683f" stroke="#472b16" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M8 10.5c2-1.8 6-1.8 8 0" stroke="#d4a071" strokeWidth="1.2" fill="none" opacity="0.6" />
        </svg>
      );
    case 'armadura_couro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M8 5.5 5 8.5l2.5 2v8h9v-8l2.5-2-3-3-2 2h-4l-2-2Z" fill="#805130" stroke="#3e2412" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M12 7.5v10.5" stroke="#b98357" strokeWidth="1.2" opacity="0.7" />
        </svg>
      );
    case 'botas_couro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M7 6h4v8l3.2 1.8V18H7V6Z" fill="#6e4324" stroke="#341e0e" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M13 8h3.5v6.5l2.5 1.3V18h-6V8Z" fill="#855330" stroke="#341e0e" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'escudo_madeira':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M12 4 6 6.8v5.5c0 4 2.7 6.8 6 8.2 3.3-1.4 6-4.2 6-8.2V6.8L12 4Z" fill="#a87c4b" stroke="#4c3318" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M12 6.8v11M8.2 11h7.6" stroke="#cbd5e1" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
        </svg>
      );
    case 'amuleto':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M8.5 5.5c0 3 1.5 5 3.5 5s3.5-2 3.5-5" stroke="#d4c49a" strokeWidth="1.5" fill="none" />
          <polygon points="12,10.5 16,14.5 12,19 8,14.5" fill="#f4c668" stroke="#785414" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'mochila_simples':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M9.5 6.5a2.5 2.5 0 0 1 5 0" stroke="#5b3d20" strokeWidth="1.8" fill="none" />
          <rect x="6" y="7" width="12" height="12" rx="3" fill="#8a6642" stroke="#452e18" strokeWidth="1.5" />
          <rect x="8.5" y="12.5" width="7" height="4.5" rx="1" fill="#a67c52" stroke="#452e18" strokeWidth="1.2" />
        </svg>
      );
    case 'tijolo_barro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="4" y="6.5" width="16" height="11" rx="1" fill="#b65e41" stroke="#4e2315" strokeWidth="1.5" />
          <path d="M4 12h16M12 6.5V12M8 12v5.5M16 12v5.5" stroke="#e2cab8" strokeWidth="1.2" opacity="0.8" />
        </svg>
      );
    case 'bloco_pedra':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="4" y="6.5" width="16" height="11" rx="1" fill="#8e9399" stroke="#363a40" strokeWidth="1.5" />
          <path d="M4 11.5h16M10 6.5v5M15 11.5v6" stroke="#4b5058" strokeWidth="1.3" />
          <path d="M5.5 8h3M11.5 13h2.2" stroke="#cbd5e1" strokeWidth="1.1" opacity="0.6" />
        </svg>
      );
    case 'tabua_madeira':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="4" y="6.5" width="16" height="11" rx="1" fill="#a47243" stroke="#472d16" strokeWidth="1.5" />
          <path d="M4 10.2h16M4 13.8h16" stroke="#5b391a" strokeWidth="1.3" />
          <path d="M6.5 8.2h5M12.5 12h5.5M7 15.6h6" stroke="#d5a672" strokeWidth="1" opacity="0.55" />
        </svg>
      );
    case 'escada_madeira_amarrada':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Hastes verticais */}
          <rect x="6" y="3" width="2.4" height="18" rx="0.8" fill="#9c6e3f" stroke="#472d16" strokeWidth="1.1" />
          <rect x="15.6" y="3" width="2.4" height="18" rx="0.8" fill="#9c6e3f" stroke="#472d16" strokeWidth="1.1" />
          {/* Degraus horizontais */}
          <rect x="6.5" y="5.6" width="11" height="2" rx="0.6" fill="#b98650" stroke="#472d16" strokeWidth="1" />
          <rect x="6.5" y="9.6" width="11" height="2" rx="0.6" fill="#b98650" stroke="#472d16" strokeWidth="1" />
          <rect x="6.5" y="13.6" width="11" height="2" rx="0.6" fill="#b98650" stroke="#472d16" strokeWidth="1" />
          <rect x="6.5" y="17.6" width="11" height="2" rx="0.6" fill="#b98650" stroke="#472d16" strokeWidth="1" />
          {/* Amarrações de fibra */}
          <path d="M5.7 5.5 8.7 7.7M8.7 5.5 5.7 7.7M15.3 5.5l3 2.2M18.3 5.5l-3 2.2" stroke="#d6bc73" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M5.7 9.5 8.7 11.7M8.7 9.5 5.7 11.7M15.3 9.5l3 2.2M18.3 9.5l-3 2.2" stroke="#d6bc73" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M5.7 13.5 8.7 15.7M8.7 13.5 5.7 15.7M15.3 13.5l3 2.2M18.3 13.5l-3 2.2" stroke="#d6bc73" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M5.7 17.5 8.7 19.7M8.7 17.5 5.7 19.7M15.3 17.5l3 2.2M18.3 17.5l-3 2.2" stroke="#d6bc73" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );
    case 'terra_seca':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M4 16.5c0-3.2 2.2-6.5 5.2-7.3 1.4-1.8 4.4-2 6-.3 2.7.5 4.8 3.6 4.8 7.6 0 1.2-1 2-2.2 2H6.2C5 18.5 4 17.7 4 16.5Z"
            fill="#9b6e45"
            stroke="#4b321b"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="9" cy="14" r="1.1" fill="#6f4c2d" />
          <circle cx="14.5" cy="13" r="1.3" fill="#b98a5b" />
          <circle cx="12.5" cy="16.2" r="0.9" fill="#664326" />
        </svg>
      );
    case 'pedra':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon
            points="6,17 4.5,11.5 9.5,6.5 15.5,7 19.5,12 17.5,17.5"
            fill="#8f959d"
            stroke="#363b42"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M7.5 11.5 12 9l4 2.5" stroke="#cbd5e1" strokeWidth="1.1" fill="none" opacity="0.7" />
        </svg>
      );
    case 'madeira':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M5 17 16.5 6.5l2.5 2.5L7.5 19.5 5 17Z" fill="#8f6037" stroke="#462b14" strokeWidth="1.4" strokeLinejoin="round" />
          <ellipse cx="17.8" cy="7.8" rx="1.8" ry="2.2" transform="rotate(-45 17.8 7.8)" fill="#c99b66" stroke="#462b14" strokeWidth="1.2" />
          <path d="M9 13.5 11 11.5" stroke="#5b3a1d" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'pa_madeira':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M6.5 19 16 9.5" stroke="#855a34" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M5 17.5 8 20.5" stroke="#b6a94c" strokeWidth="2" strokeLinecap="round" />
          <path
            d="M13.8 7.3 17.3 4c1.6-.6 3.3 1.1 2.7 2.7l-3.3 3.5-2.9-2.9Z"
            fill="#b58652"
            stroke="#4e321a"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M12.7 8.4 15.6 11.3" stroke="#b6a94c" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'pederneira_pedra':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon
            points="5.5,16.5 4.8,11.5 9.2,8 12.8,10.5 11.2,17"
            fill="#666d76"
            stroke="#2a2f36"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M13.5 14.5 18.8 9" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M14.5 6.5 15.5 8.5M17.5 13 19.5 14M13 10l-1.5-1.5" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'forno_tijolos':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M4.5 19v-6.5a7.5 7.5 0 0 1 15 0V19H4.5Z"
            fill="#85888e"
            stroke="#32363c"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="10.2" y="3.5" width="3.6" height="3.2" fill="#70747a" stroke="#32363c" strokeWidth="1.3" />
          <path d="M8.8 19v-4.2a3.2 3.2 0 0 1 6.4 0V19H8.8Z" fill="#2c1912" stroke="#32363c" strokeWidth="1.2" />
          <path d="M10.4 18.2c0-1.6 1.6-2.8 1.6-2.8s1.6 1.2 1.6 2.8" fill="#f97316" />
        </svg>
      );
    case 'tijolo_argila':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon points="4,12 12,8 20,12 12,16" fill="#d87f52" stroke="#5b2b18" strokeWidth="1.3" strokeLinejoin="round" />
          <polygon points="4,12 12,16 12,19.5 4,15.5" fill="#b45d36" stroke="#5b2b18" strokeWidth="1.3" strokeLinejoin="round" />
          <polygon points="20,12 12,16 12,19.5 20,15.5" fill="#9a4b28" stroke="#5b2b18" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case 'carne_crua':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M6.5 16.5c-2.2-1.8-2.2-6 0.6-8.4 2.8-2.4 8.2-3.2 10.6-0.8 2.4 2.4 1.6 7.4-1.4 9.6-3 2.2-7.6 1.4-9.8-0.4Z"
            fill="#c85a4c"
            stroke="#5a211b"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="11.5" cy="11.8" r="2.2" fill="#f3e9dc" stroke="#8a6d56" strokeWidth="1" />
          <path d="M14.5 9.2c1.2.4 1.8 1.6 1.5 3.1" stroke="#f0a89a" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'couro':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M7 5.5 12 7l5-1.5 1.8 4.2-1.6 2.8 1.6 4.8-4.3 2.2-2.5-1.6-2.5 1.6-4.3-2.2 1.6-4.8-1.6-2.8L7 5.5Z"
            fill="#9b6338"
            stroke="#4a2b14"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M9.5 10.5c1.5 1 3.5 1 5 0M9 14.5c2 1 4 1 6 0" stroke="#c89262" strokeWidth="1.1" strokeLinecap="round" fill="none" opacity="0.7" />
        </svg>
      );
    case 'pena':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M19 4.5c-4.5 0-9.2 3.2-11.5 8.5-.6 1.4-.4 2.5.4 3.2l2.1.3c5.2-1.2 9-6.4 9-12Z"
            fill="#efeae0"
            stroke="#6e6559"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M5.2 19.2 16.5 7.5" stroke="#8a7f70" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M11.2 9.2l1.8 2.2M13.6 7.4l1.5 1.8" stroke="#c2bab0" strokeWidth="1" strokeLinecap="round" />
        </svg>
      );
    case 'osso':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M8.5 13.5 13.5 8.5c-.7-1.1-.4-2.5.6-3.2 1-.7 2.4-.5 3.1.5.7-.3 1.6-.1 2.2.5.8.8.8 2.2 0 3-.7.7-1.9.8-2.7.2l-5 5c.6.8.5 2-.2 2.7-.8.8-2.2.8-3 0-.6-.6-.8-1.5-.5-2.2-1-.7-1.2-2.1-.5-3.1.7-1 2.1-1.3 3.2-.6Z"
            fill="#e8e2d2"
            stroke="#6b6352"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'essencia_sombria':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 4.2c2.8 4.2 6.2 7.2 6.2 10.6a6.2 6.2 0 1 1-12.4 0c0-3.4 3.4-6.4 6.2-10.6Z"
            fill="#6f58b8"
            stroke="#2f225c"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="10.2" cy="14" r="1.8" fill="#c4b5fd" opacity="0.85" />
          <circle cx="14" cy="12.5" r="1" fill="#e9d5ff" opacity="0.7" />
        </svg>
      );
  }
}
