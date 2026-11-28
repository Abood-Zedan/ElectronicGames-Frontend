export default function CustomerAccountStatus({ active }) {
  return <span className={`customers-status${active ? '' : ' inactive'}`}>{active ? 'Active' : 'Disabled'}</span>;
}
