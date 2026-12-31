-- 014: 試合結果がある大会参加者は消せない（20260821010000 の CASCADE を取り消す）。
-- 記録が誤って消えないようにする。修正ポイントは既存どおり CASCADE。

ALTER TABLE public.match_results
  DROP CONSTRAINT match_results_tournament_participant_id_fkey;

ALTER TABLE public.match_results
  ADD CONSTRAINT match_results_tournament_participant_id_fkey
    FOREIGN KEY (tournament_participant_id)
    REFERENCES public.tournament_participants (id)
    ON DELETE RESTRICT;
