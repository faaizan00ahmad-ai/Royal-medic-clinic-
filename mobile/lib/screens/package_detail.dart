import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui.dart';

/// Packages are requested, not booked online: the clinic calls back to arrange tests and a time.
class PackageDetail extends StatelessWidget {
  const PackageDetail({super.key, required this.pkg, required this.catalogue});
  final PackageItem pkg;
  final Catalogue catalogue;
  @override
  Widget build(BuildContext context) {
    final phone = catalogue.clinic.phones.firstOrNull;
    return Scaffold(
      appBar: AppBar(title: Text(pkg.name)),
      body: ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 24), children: [
        Row(children: [
          if (pkg.tier != null) Pill(pkg.tier!),
          if (pkg.popular) ...[
            const SizedBox(width: 6),
            const Pill('Most chosen', color: Brand.red, bg: Color(0xFFFBEAEC)),
          ],
        ]),
        const SizedBox(height: 10),
        Display(pkg.name, size: 34),
        const SizedBox(height: 6),
        Text(pkg.tagline, style: const TextStyle(fontSize: 16, color: Brand.muted, height: 1.4)),
        const SizedBox(height: 14),
        Wrap(spacing: 8, children: [Pill(pkg.price), Pill(pkg.duration)]),
        const SizedBox(height: 18),
        for (final p in pkg.intro)
          Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(p, style: const TextStyle(height: 1.5))),
        if (pkg.variants.isNotEmpty) ...[
          const SizedBox(height: 8),
          const Text('Options', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
          const SizedBox(height: 8),
          CardBox(
            padding: EdgeInsets.zero,
            child: Column(children: [
              for (final (i, v) in pkg.variants.indexed) ...[
                if (i > 0) const Divider(),
                ListTile(
                  title: Text(v.label),
                  trailing: Text(v.price, style: const TextStyle(fontWeight: FontWeight.w800, color: Brand.navy)),
                ),
              ],
            ]),
          ),
        ],
        for (final group in pkg.included) ...[
          const SizedBox(height: 18),
          Text(group.title ?? 'What is included', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
          const SizedBox(height: 8),
          for (final item in group.items)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Icon(Icons.check_circle, color: Brand.green, size: 20),
                const SizedBox(width: 8),
                Expanded(child: Text(item, style: const TextStyle(height: 1.35))),
              ]),
            ),
        ],
        const SizedBox(height: 18),
        const Notice('Tell us which package you would like and we will call you to arrange the tests and a time.'),
      ]),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
          child: Row(children: [
            if (phone != null) ...[
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => callClinic(context, phone),
                  icon: const Icon(Icons.call_outlined),
                  label: const Text('Call'),
                ),
              ),
              const SizedBox(width: 10),
            ],
            Expanded(
              flex: 2,
              child: FilledButton(
                onPressed: () => openUrl(context, '$site/contact?package=${pkg.slug}#message'),
                child: const Text('Request this package'),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}
