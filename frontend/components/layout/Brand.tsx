import { Link } from 'react-router';
import { useTheme } from '@/app/theme-context';

export function Brand() {
  const { resolved } = useTheme();
  return (
    <Link to="/" aria-label="Kinspace home" className="brand-link">
      <img
        className="brand-logo"
        src={resolved === 'dark' ? '/kinspace-logo-dark.svg' : '/kinspace-logo.svg'}
        alt="Kinspace"
        width={364}
        height={96}
      />
    </Link>
  );
}
