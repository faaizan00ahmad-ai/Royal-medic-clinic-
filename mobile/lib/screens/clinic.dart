import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../format.dart';
import '../ui.dart';

class ClinicScreen extends StatelessWidget {
  const ClinicScreen({super.key, required this.catalogue});
  final Catalogue catalogue;
  @override
  Widget build(BuildContext context) {
    final c = catalogue.clinic;
    final todayIdx = DateTime.now().weekday % 7; // API: 0 = Sunday
    // Monday first, as Irish calendars show it.
    final week = [for (final d in [1, 2, 3, 4, 5, 6, 0]) c.hours.where((h) => h.weekday == d).firstOrNull ?? (weekday: d, ranges: <(int, int)>[])];
    final t = today();
    final closures = c.closures.where((x) => x.end.compareTo(t) >= 0).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Clinic')),
      body: ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 24), children: [
        CardBox(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Display(c.name, size: 28),
            const SizedBox(height: 6),
            Text(c.address ?? '${c.town}. Address to be confirmed before opening.',
                style: const TextStyle(color: Brand.muted, height: 1.4)),
            const SizedBox(height: 14),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final p in c.phones)
                OutlinedButton.icon(
                  onPressed: () => callClinic(context, p),
                  icon: const Icon(Icons.call_outlined, size: 18),
                  label: Text(p),
                ),
              if (c.email.isNotEmpty)
                OutlinedButton.icon(
                  onPressed: () => openUrl(context, 'mailto:${c.email}'),
                  icon: const Icon(Icons.mail_outline, size: 18),
                  label: const Text('Email'),
                ),
              if (c.directionsUrl != null)
                OutlinedButton.icon(
                  onPressed: () => openUrl(context, c.directionsUrl!),
                  icon: const Icon(Icons.directions_outlined, size: 18),
                  label: const Text('Directions'),
                ),
            ]),
          ]),
        ),
        const SizedBox(height: 22),
        const Text('Opening hours', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
        const SizedBox(height: 8),
        CardBox(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Column(children: [
            for (final h in week)
              Container(
                color: h.weekday == todayIdx ? const Color(0xFFEEF2F8) : null,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
                child: Row(children: [
                  Expanded(
                    child: Text(
                      weekdaysLong[(h.weekday + 6) % 7] + (h.weekday == todayIdx ? ' (today)' : ''),
                      style: TextStyle(fontWeight: h.weekday == todayIdx ? FontWeight.w800 : FontWeight.w500),
                    ),
                  ),
                  Text(
                    h.ranges.isEmpty ? 'Closed' : h.ranges.map((r) => '${hhmm(r.$1)}–${hhmm(r.$2)}').join(', '),
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: h.ranges.isEmpty ? Brand.muted : Brand.navy,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ]),
              ),
          ]),
        ),
        if (closures.isNotEmpty) ...[
          const SizedBox(height: 14),
          Notice(
            closures
                .map((x) => x.start == x.end
                    ? '${dayShort(x.start)}${x.partial ? ' (part of the day)' : ''}'
                    : '${dayShort(x.start)} to ${dayShort(x.end)}')
                .join('\n'),
            title: 'Closed on',
            tone: Tone.warn,
          ),
        ],
        const SizedBox(height: 22),
        const Text('Access', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
        const SizedBox(height: 8),
        Text(c.accessibility, style: const TextStyle(height: 1.5)),
        const SizedBox(height: 22),
        const EmergencyCard(),
        const SizedBox(height: 22),
        CardBox(
          padding: EdgeInsets.zero,
          child: Column(children: [
            ListTile(
              leading: const Icon(Icons.public),
              title: const Text('Website'),
              trailing: const Icon(Icons.open_in_new, size: 18),
              onTap: () => openUrl(context, site),
            ),
            const Divider(),
            ListTile(
              leading: const Icon(Icons.privacy_tip_outlined),
              title: const Text('Privacy notice'),
              trailing: const Icon(Icons.open_in_new, size: 18),
              onTap: () => openUrl(context, '$site/privacy'),
            ),
            const Divider(),
            ListTile(
              leading: const Icon(Icons.gavel_outlined),
              title: const Text('Booking terms'),
              trailing: const Icon(Icons.open_in_new, size: 18),
              onTap: () => openUrl(context, '$site/terms'),
            ),
          ]),
        ),
        const SizedBox(height: 18),
        Center(
          child: Text('Royal Medics app 1.0${catalogue.demo ? ' · demo' : ''}',
              style: const TextStyle(color: Brand.muted, fontSize: 12.5)),
        ),
      ]),
    );
  }
}
