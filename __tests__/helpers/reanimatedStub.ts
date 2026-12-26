/**
 * A tiny stand-in for react-native-reanimated in component tests. Its own
 * Jest mock loads the native Worklets module, which is not available in
 * Jest with the Android/iOS preset. Only what the tested components use.
 */
import { Text, View } from 'react-native';

const chain = (): unknown =>
  new Proxy(function animation() {}, {
    get: () => chain,
    apply: () => chain(),
  });

const reanimatedStub = {
  __esModule: true,
  default: { View, Text },
  useSharedValue: <T,>(value: T) => ({ value }),
  useAnimatedStyle: (fn: () => object) => fn(),
  useReducedMotion: () => true,
  withSpring: <T,>(value: T) => value,
  withTiming: <T,>(value: T) => value,
  runOnJS: <T,>(fn: T) => fn,
  Easing: { in: () => 0, out: () => 0, cubic: 0, inOut: () => 0 },
  FadeIn: chain(),
  FadeInDown: chain(),
  FadeInUp: chain(),
  FadeOut: chain(),
  LinearTransition: chain(),
};

export default reanimatedStub;
