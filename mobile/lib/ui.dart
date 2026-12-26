import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import 'format.dart';

/// Brand colours from the logo.
class Brand {
  static const navy = Color(0xFF17335B);
  static const navyDark = Color(0xFF0F2447);
  static const red = Color(0xFF9B1C2B);
  static const silver = Color(0xFFA9ABB0);
  static const ink = Color(0xFF1B2433);
  static const muted = Color(0xFF5B6475);
  static const line = Color(0xFFE3E6EC);
  static const paper = Color(0xFFF6F5F2);
  static const green = Color(0xFF1E6B47);
  static const amber = Color(0xFF8A5A00);
}

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: Brand.navy,
    primary: Brand.navy,
    secondary: Brand.red,
    surface: Colors.white,
  );
  final base = ThemeData(useMaterial3: true, colorScheme: scheme, fontFamily: 'Manrope');
  return base.copyWith(
    scaffoldBackgroundColor: Brand.paper,
    textTheme: base.textTheme.apply(bodyColor: Brand.ink, displayColor: Brand.ink),
    appBarTheme: const AppBarTheme(
      backgroundColor: Brand.paper,
      foregroundColor: Brand.ink,
      elevation: 0,
      scrolledUnderElevation: 0.5,
      centerTitle: false,
      titleTextStyle: TextStyle(fontFamily: 'Manrope', fontSize: 18, fontWeight: FontWeight.w700, color: Brand.ink),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Brand.navy,
        foregroundColor: Colors.white,
        minimumSize: const Size(48, 52),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(fontFamily: 'Manrope', fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: Brand.navy,
        minimumSize: const Size(48, 48),
        side: const BorderSide(color: Brand.line, width: 1.5),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(fontFamily: 'Manrope', fontSize: 15, fontWeight: FontWeight.w700),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Brand.line)),
      enabledBorder:
          OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Brand.line)),
      focusedBorder:
          OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Brand.navy, width: 2)),
      errorBorder:
          OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Brand.red)),
    ),
    chipTheme: base.chipTheme.copyWith(
      shape: const StadiumBorder(side: BorderSide(color: Brand.line)),
      labelStyle: const TextStyle(fontFamily: 'Manrope', fontWeight: FontWeight.w600),
    ),
    dividerTheme: const DividerThemeData(color: Brand.line, space: 1),
  );
}

/// Serif display heading with an optional italic second part: "See a doctor *without the wait.*"
class Display extends StatelessWidget {
  const Display(this.text, {super.key, this.em, this.size = 32, this.color = Brand.ink});
  final String text;
  final String? em;
  final double size;
  final Color color;
  @override
  Widget build(BuildContext context) => Text.rich(
        TextSpan(children: [
          TextSpan(text: text),
          if (em != null) TextSpan(text: em, style: const TextStyle(fontStyle: FontStyle.italic)),
        ]),
        style: TextStyle(fontFamily: 'InstrumentSerif', fontSize: size, height: 1.08, color: color),
      );
}

class Eyebrow extends StatelessWidget {
  const Eyebrow(this.text, {super.key, this.color = Brand.red});
  final String text;
  final Color color;
  @override
  Widget build(BuildContext context) => Text(
        text.toUpperCase(),
        style: TextStyle(fontSize: 12, letterSpacing: 1.4, fontWeight: FontWeight.w800, color: color),
      );
}

class CardBox extends StatelessWidget {
  const CardBox({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.onTap, this.color});
  final Widget child;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  final Color? color;
  @override
  Widget build(BuildContext context) => Material(
        color: color ?? Colors.white,
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Container(
            padding: padding,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: Brand.line),
            ),
            child: child,
          ),
        ),
      );
}

enum Tone { info, warn, danger, ok }

class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.tone = Tone.info, this.title, this.action});
  final String text;
  final String? title;
  final Tone tone;
  final Widget? action;
  @override
  Widget build(BuildContext context) {
    final (bg, fg, icon) = switch (tone) {
      Tone.info => (const Color(0xFFEEF2F8), Brand.navy, Icons.info_outline),
      Tone.warn => (const Color(0xFFFFF4DE), Brand.amber, Icons.schedule),
      Tone.danger => (const Color(0xFFFBEAEC), Brand.red, Icons.error_outline),
      Tone.ok => (const Color(0xFFE7F4EC), Brand.green, Icons.check_circle_outline),
    };
    return Semantics(
      liveRegion: tone == Tone.danger,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, color: fg, size: 22),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (title != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 2),
                  child: Text(title!, style: TextStyle(fontWeight: FontWeight.w800, color: fg)),
                ),
              Text(text, style: TextStyle(color: fg, height: 1.4)),
              if (action != null) Padding(padding: const EdgeInsets.only(top: 8), child: action),
            ]),
          ),
        ]),
      ),
    );
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing});
  final String text;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 28, 20, 12),
        child: Row(children: [
          Expanded(child: Text(text, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
          ?trailing,
        ]),
      );
}

class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.color = Brand.navy, this.bg = const Color(0xFFEEF2F8)});
  final String text;
  final Color color, bg;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
        child: Text(text, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: color)),
      );
}

IconData categoryIcon(String? slug) => switch (slug) {
      'tests' => Icons.biotech_outlined,
      _ => Icons.medical_services_outlined,
    };

IconData serviceIcon(String slug) => switch (slug) {
      'phone-consultation' => Icons.phone_in_talk_outlined,
      'urgent-care' => Icons.flash_on_outlined,
      'blood-collection' => Icons.water_drop_outlined,
      'sick-certificate' => Icons.description_outlined,
      'driving-medical' => Icons.directions_car_outlined,
      'heart-screening' => Icons.monitor_heart_outlined,
      _ => Icons.medical_services_outlined,
    };

Future<void> openUrl(BuildContext context, String url) async {
  final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not open $url')));
  }
}

Future<void> callClinic(BuildContext context, String phone) => openUrl(context, telHref(phone));

/// Emergency reminder shown on home and in booking. Booking is never for emergencies.
class EmergencyCard extends StatelessWidget {
  const EmergencyCard({super.key});
  @override
  Widget build(BuildContext context) => CardBox(
        color: const Color(0xFFFBEAEC),
        onTap: () => openUrl(context, 'tel:112'),
        child: const Row(children: [
          Icon(Icons.emergency_outlined, color: Brand.red, size: 28),
          SizedBox(width: 12),
          Expanded(
            child: Text.rich(TextSpan(children: [
              TextSpan(text: 'Emergency? ', style: TextStyle(fontWeight: FontWeight.w800)),
              TextSpan(text: 'Do not book. Call 112 or 999, or go to your nearest emergency department.'),
            ]), style: TextStyle(color: Brand.red, height: 1.4)),
          ),
        ]),
      );
}

class LoadingView extends StatelessWidget {
  const LoadingView({super.key, this.label = 'Loading…'});
  final String label;
  @override
  Widget build(BuildContext context) => Center(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const CircularProgressIndicator(color: Brand.navy),
          const SizedBox(height: 14),
          Text(label, style: const TextStyle(color: Brand.muted)),
        ]),
      );
}
