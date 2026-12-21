# Synchronisation Garmin → COACH

L'appli ne lit jamais Garmin directement. Une tâche planifiée de Claude (toutes les 3 h environ) lit les données via AthleteData,
puis les écrit dans Firestore avec le compte de synchronisation. Aucune donnée n'est stockée dans ce dépôt.

## Documents Firestore

| Chemin | Écrit par | Contenu |
|---|---|---|
| `garmin/activities` | synchro | `{at, items: [{activityId, local_date, activityName, activityType, distanceInMeters, durationInSeconds, averageSpeedInMetersPerSecond, totalElevationGainInMeters, averageHeartRateInBeatsPerMinute, steps}]}` (56 derniers jours) |
| `garmin/hrv` | synchro | `{at, items: [{calendarDate, lastNightAvg, trailing_7night_avg_ms}]}` (30 nuits) |
| `garmin/sleep` | synchro | `{at, items: [{woke, asleep_min, score}]}` (21 nuits) |
| `garmin/daily` | synchro | `{at, items: [{calendarDate, bodyBatteryAtWakeTime, restingHeartRateInBeatsPerMinute, steps}]}` (14 jours) |
| `traces/{activityId}` | synchro | `{pts: [lat, lng, lat, lng, …]}` une course extérieure, un point toutes les 10 s |
| `coach/programme` | coach | `{semaine (lundi AAAA-MM-JJ), km_prevu, seances: [{date, titre, contenu}]}` |
| `coach/objectifs` | coach | `{cross: [{date, nom, detail}], epreuves: [{epreuve, objectif, dernier, quand, progression?}]}` |
| `coach/journal` | coach | `{retours: [{date, seance, difficulte, plaisir, douleur, note}], pesees: [{date, kg}], semaines: [{semaine, km_prevu}]}` |
| `retours/{auto}` | appli (Séb) | `{date, seance, difficulte, plaisir, douleur, note, saisi_le}` |
| `pesees/{AAAA-MM-JJ}` | appli (Séb) | `{date, kg, saisi_le}` |

Pas de zones cardiaques ni de VMA dans l'appli.
