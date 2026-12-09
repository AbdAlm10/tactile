import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, Pressable } from 'react-native';

const items = [{ label: 'Fast' }, { label: 'Native' }];

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Hello from React Native</Text>
      <Text>Tap anything to edit it.</Text>
      {items.map((i) => (
        <Text key={i.label} style={{ color: '#475569' }}>{i.label}</Text>
      ))}
      <Pressable style={[styles.button, { marginTop: 16 }]}>
        <Text style={styles.buttonText}>Get started</Text>
      </Pressable>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '700' },
  button: { backgroundColor: '#7c3aed', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  buttonText: { color: '#fff', fontWeight: '600' },
});
