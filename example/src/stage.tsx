import Svg, {
  Circle,
  Ellipse,
  G,
  Path,
  Rect,
  Defs,
  LinearGradient,
  Stop,
} from 'react-native-svg';
import { StyleSheet, View } from 'react-native';

function Spark({
  x,
  y,
  scale = 1,
  color = '#ffdb79',
}: {
  x: number;
  y: number;
  scale?: number;
  color?: string;
}) {
  return (
    <Path
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill={color}
      d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
    />
  );
}

export function Mark() {
  return (
    <Svg width={30} height={30} viewBox="0 0 30 30">
      <Rect width={30} height={30} rx={9} fill="#301e54" />
      <Spark x={13} y={16} scale={0.92} />
      <Spark x={22} y={8} scale={0.35} color="#fff" />
    </Svg>
  );
}

export function Stage() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'flex-end' }]}>
      <Svg width="66%" height="100%" viewBox="-36 0 236 254" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="beam" x1="0" y1="0" x2=".3" y2="1">
            <Stop offset="0" stopColor="#ffeaa3" stopOpacity=".95" />
            <Stop offset="1" stopColor="#ffbc64" stopOpacity=".25" />
          </LinearGradient>
        </Defs>
        <Path fill="#452781" d="M18 0H200V254H40Q190 134 18 0" />
        <Path fill="#7145ba" d="M22 0H200V254H90Q196 119 22 0" />
        <Path fill="#9065df" d="M88 0H200V254H124Q218 152 88 0" />
        <Path fill="#583497" d="M139 0H200V254H177Q220 142 139 0" />
        <Ellipse cx={94} cy={222} rx={100} ry={25} fill="#1d143b" />
        <Ellipse cx={89} cy={208} rx={93} ry={20} fill="#7147a9" />
        <Path d="M113 51L143 68L166 205Q99 238 10 206Z" fill="url(#beam)" />
        <Ellipse cx={88} cy={205} rx={78} ry={14} fill="#ffc669" />
        <Ellipse cx={88} cy={204} rx={57} ry={9} fill="#fff2ba" />
        <Ellipse cx={90} cy={201} rx={19} ry={3} fill="#f5af4d" />
        <G rotation={30} origin="128,56">
          <Rect x={122} y={-25} width={11} height={63} fill="#18112e" />
          <Rect x={110} y={13} width={36} height={46} rx={9} fill="#1c1435" />
          <Path d="M107 40H149L157 63H99Z" fill="#251947" />
          <Path d="M110 41H119L114 60H102Z" fill="#51387c" />
          <Rect x={101} y={60} width={54} height={7} rx={3} fill="#ffe59a" />
          <Circle cx={128} cy={29} r={5} fill="#916cd7" />
        </G>
        <Spark x={87} y={144} scale={3.9} />
        <Spark x={87} y={144} scale={2.05} color="#fffae5" />
        <Spark x={129} y={114} scale={0.8} color="#fff" />
        <Spark x={49} y={75} scale={0.65} />
        <Spark x={130} y={169} scale={0.55} />
        <Spark x={43} y={171} scale={0.45} color="#fff" />
        <Circle cx={52} cy={119} r={2} fill="#fff" />
        <Circle cx={70} cy={92} r={1.8} fill="#ffd086" />
      </Svg>
    </View>
  );
}
