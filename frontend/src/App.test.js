import { render, screen } from '@testing-library/react';
import App from './App';

test('renders command center title', () => {
  render(<App />);
  const heading = screen.getByText(/cyber intelligence command center/i);
  expect(heading).toBeInTheDocument();
});
