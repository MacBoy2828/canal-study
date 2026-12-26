import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { goalProgress } from '@/src/study/dailyGoal';
import { fonts, themedStyles, useTheme } from '@/src/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = {
  answered: number;
  goal: number;
  size?: number;
};

/** Today's cards against the daily goal, as a ring with the count inside. */
export function GoalRing({ answered, goal, size = 52 }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const target = goalProgress(answered, goal);
  const done = answered >= goal;
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(target);

  useEffect(() => {
    progress.value = reduceMotion
      ? target
      : withTiming(target, { duration: 450, easing: Easing.out(Easing.cubic) });
  }, [progress, reduceMotion, target]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Daily goal: ${answered} of ${goal} cards today`}
      accessibilityValue={{ min: 0, max: goal, now: Math.min(answered, goal) }}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.cardSunk}
          strokeWidth={stroke}
          fill={colors.card}
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={done ? colors.correct : colors.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={styles.count} numberOfLines={1} adjustsFontSizeToFit>
          {answered}
        </Text>
        <Text style={styles.goal} numberOfLines={1}>
          /{goal}
        </Text>
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    lineHeight: 17,
    color: colors.text,
  },
  goal: {
    fontFamily: fonts.body,
    fontSize: 10,
    lineHeight: 12,
    color: colors.muted,
  },
}));
