import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { DirectionSwitch } from '@/src/components/DirectionSwitch';
import { PressableScale } from '@/src/components/PressableScale';
import type { Deck } from '@/src/db/types';

jest.mock('react-native-reanimated', () => require('./helpers/reanimatedStub').default);

const deck: Deck = {
  id: 'd',
  sourceLanguage: 'Dutch',
  destinationLanguage: 'Persian',
  questionDirection: 'mix',
  createdAt: 0,
  updatedAt: 0,
};

describe('DirectionSwitch', () => {
  test('the picker shows all three directions with the pair’s names', async () => {
    const onChange = jest.fn();
    await render(<DirectionSwitch deck={deck} onChange={onChange} />);
    await fireEvent.press(screen.getByLabelText(/Question direction: Mix/));
    expect(screen.getByText('Ask which side?')).toBeTruthy();
    expect(screen.getByText('Dutch → Persian')).toBeTruthy();
    expect(screen.getByText('Persian → Dutch')).toBeTruthy();
    // "Mix" is both on the pill and in the list.
    expect(screen.getAllByText('Mix').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('See the Dutch word, answer in Persian')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Persian → Dutch'));
    expect(onChange).toHaveBeenCalledWith('dest-to-source');
  });

  test('a one-way direction uses a short label on the pill', async () => {
    await render(<DirectionSwitch deck={{ ...deck, questionDirection: 'dest-to-source' }} onChange={jest.fn()} />);
    expect(screen.getByLabelText(/Question direction: Persian → Dutch/)).toBeTruthy();
    expect(screen.getByText('FA → NL')).toBeTruthy();
  });
});

describe('PressableScale', () => {
  // The root cause of the empty options: a row layout must reach the view
  // that holds the children, not only the outer pressable.
  test('lays out its children with the layout given in style', async () => {
    await render(
      <PressableScale style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <Text>a</Text>
        <Text>b</Text>
      </PressableScale>
    );
    const content = StyleSheet.flatten(screen.getByTestId('pressable-scale-content').props.style);
    expect(content).toMatchObject({ flexDirection: 'row', gap: 8, alignItems: 'flex-start', flexGrow: 1 });
  });

  test('centers content by default', async () => {
    await render(
      <PressableScale>
        <Text>a</Text>
      </PressableScale>
    );
    const content = StyleSheet.flatten(screen.getByTestId('pressable-scale-content').props.style);
    expect(content).toMatchObject({ alignItems: 'center', justifyContent: 'center' });
    expect(content.flexDirection).toBeUndefined();
  });
});
