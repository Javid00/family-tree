import type { Gender } from '../types';

type Props = {
  value: Gender | '';
  onChange: (value: Gender | '') => void;
  required?: boolean;
};

export function GenderSelect({ value, onChange, required = false }: Props) {
  return (
    <select value={value} required={required} onChange={(event) => {
      const selected = event.currentTarget.value;
      if (selected === '' || selected === 'female' || selected === 'male' || selected === 'other') {
        onChange(selected);
      } else {
        throw new Error('Invalid gender selection.');
      }
    }}>
      <option value="">{required ? 'Select gender' : 'Not specified'}</option>
      <option value="female">Female</option>
      <option value="male">Male</option>
      <option value="other">Other</option>
    </select>
  );
}
