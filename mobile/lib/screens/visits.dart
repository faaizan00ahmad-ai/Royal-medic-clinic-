import 'package:material_ui/material_ui.dart';

import '../store.dart';
import '../ui.dart';

class VisitsScreen extends StatelessWidget {
  const VisitsScreen({super.key, required this.bookings, required this.onBook, required this.onChanged});
  final List<SavedBooking> bookings;
  final void Function([String? slug]) onBook;
  final Future<void> Function() onChanged;

  @override
  Widget build(BuildContext context) {
    final upcoming = bookings.where((b) => b.upcoming).toList();
    final past = bookings.where((b) => !b.upcoming).toList().reversed.toList();
    return Scaffold(
      appBar: AppBar(title: const Text('My visits')),
      body: bookings.isEmpty
          ? Padding(
              padding: const EdgeInsets.all(28),
              child: Center(
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.event_available_outlined, size: 56, color: Brand.silver),
                  const SizedBox(height: 16),
                  const Display('No visits yet.', size: 30),
                  const SizedBox(height: 8),
                  const Text(
                    'Appointments you book in this app appear here, with a link to change or cancel them.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Brand.muted, height: 1.45),
                  ),
                  const SizedBox(height: 20),
                  FilledButton(onPressed: onBook, child: const Text('Book an appointment')),
                ]),
              ),
            )
          : ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 24), children: [
              if (upcoming.isNotEmpty) ...[
                const Padding(padding: EdgeInsets.only(bottom: 10), child: Eyebrow('Upcoming', color: Brand.green)),
                for (final b in upcoming) _Visit(b, onChanged: onChanged),
              ],
              if (past.isNotEmpty) ...[
                const Padding(padding: EdgeInsets.fromLTRB(0, 16, 0, 10), child: Eyebrow('Past', color: Brand.muted)),
                for (final b in past) _Visit(b, onChanged: onChanged, past: true),
              ],
              const SizedBox(height: 10),
              const Text(
                'Changed or cancelled on the website or by phone? The confirmation email always has the latest details.',
                style: TextStyle(color: Brand.muted, fontSize: 13, height: 1.4),
              ),
            ]),
    );
  }
}

class _Visit extends StatelessWidget {
  const _Visit(this.b, {required this.onChanged, this.past = false});
  final SavedBooking b;
  final Future<void> Function() onChanged;
  final bool past;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: CardBox(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(
                child: Text(b.serviceName,
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: past ? Brand.muted : Brand.ink)),
              ),
              if (b.checkoutUrl != null && !past)
                const Pill('Payment pending', color: Brand.amber, bg: Color(0xFFFFF4DE))
              else if (!past)
                const Pill('Confirmed', color: Brand.green, bg: Color(0xFFE7F4EC)),
            ]),
            const SizedBox(height: 6),
            Row(children: [
              const Icon(Icons.event, size: 18, color: Brand.muted),
              const SizedBox(width: 6),
              Text('${b.dayLabel} at ${b.timeLabel}', style: const TextStyle(fontWeight: FontWeight.w600)),
            ]),
            const SizedBox(height: 4),
            Text(
              [if (b.patientName.isNotEmpty) b.patientName, if (b.doctorName.isNotEmpty) b.doctorName, b.price]
                  .join(' · '),
              style: const TextStyle(color: Brand.muted),
            ),
            if (b.payAtClinic && !past)
              const Padding(
                padding: EdgeInsets.only(top: 4),
                child: Text('Pay at the clinic', style: TextStyle(color: Brand.muted)),
              ),
            const SizedBox(height: 12),
            Wrap(spacing: 8, runSpacing: 8, children: [
              if (b.checkoutUrl != null && !past)
                FilledButton(onPressed: () => openUrl(context, b.checkoutUrl!), child: const Text('Complete payment')),
              if (b.manageUrl != null && !past)
                OutlinedButton(onPressed: () => openUrl(context, b.manageUrl!), child: const Text('Change or cancel')),
              TextButton(
                onPressed: () async {
                  final ok = await showDialog<bool>(
                    context: context,
                    builder: (ctx) => AlertDialog(
                      title: const Text('Remove from this list?'),
                      content: Text(
                          'This only removes “${b.serviceName}” from the app. It does not cancel the appointment.'),
                      actions: [
                        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep')),
                        TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Remove')),
                      ],
                    ),
                  );
                  if (ok == true) {
                    await removeBooking(b.id);
                    await onChanged();
                  }
                },
                child: const Text('Remove'),
              ),
            ]),
          ]),
        ),
      );
}
