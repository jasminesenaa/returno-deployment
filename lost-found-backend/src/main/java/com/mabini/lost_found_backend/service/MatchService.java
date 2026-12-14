package com.mabini.lost_found_backend.service;

import com.mabini.lost_found_backend.entity.Item;
import com.mabini.lost_found_backend.repository.ItemRepository;

import org.springframework.stereotype.Service;

import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Suggests which approved FOUND reports may belong to which approved LOST
 * reports. Each pair gets a score from 0 to 100. Only pairs that reach
 * MIN_SCORE are suggested.
 *
 * Scoring (a pair must share at least one word):
 *   category matches ........ 40 (0 if the categories are different)
 *   item name similarity .... up to 30
 *   description similarity .. up to 15
 *   same location ........... 10 (5 if one location contains the other)
 *   dates close together .... up to 5
 *
 * A different category does not rule a pair out. It only loses the 40
 * category points, so such a pair reaches MIN_SCORE only when everything
 * else (name, description, location and date) matches closely, because the
 * other parts add up to 60 at most.
 */
@Service
public class MatchService {

    public static final int MIN_SCORE = 60;

    private static final Set<String> STOP_WORDS = Set.of(
            "the", "and", "with", "for", "from", "near", "item", "lost",
            "found", "has", "was", "are", "this", "that", "its", "have");

    private final ItemRepository itemRepository;

    public MatchService(ItemRepository itemRepository) {
        this.itemRepository = itemRepository;
    }

    // A suggested pair of one lost report and one found report.

    public static class Match {

        private final Item lost;
        private final Item found;
        private final int score;

        public Match(Item lost, Item found, int score) {
            this.lost = lost;
            this.found = found;
            this.score = score;
        }

        public Item getLost() {
            return lost;
        }

        public Item getFound() {
            return found;
        }

        public int getScore() {
            return score;
        }
    }

    // Every suggested pair among approved reports (for admins).

    public List<Match> findAllMatches() {

        List<Item> lostItems =
                itemRepository.findByReportTypeAndStatus("LOST", "APPROVED");
        List<Item> foundItems =
                itemRepository.findByReportTypeAndStatus("FOUND", "APPROVED");

        List<Match> matches = new ArrayList<>();

        for (Item lost : lostItems) {
            for (Item found : foundItems) {
                addIfMatch(matches, lost, found);
            }
        }

        sortBestFirst(matches);
        return matches;
    }

    // Approved found reports that may match one lost report.

    public List<Match> findMatchesForLost(Item lost) {

        List<Match> matches = new ArrayList<>();

        for (Item found : itemRepository
                .findByReportTypeAndStatus("FOUND", "APPROVED")) {
            addIfMatch(matches, lost, found);
        }

        sortBestFirst(matches);
        return matches;
    }

    // Approved lost reports that may match one found report.

    public List<Match> findMatchesForFound(Item found) {

        List<Match> matches = new ArrayList<>();

        for (Item lost : itemRepository
                .findByReportTypeAndStatus("LOST", "APPROVED")) {
            addIfMatch(matches, lost, found);
        }

        sortBestFirst(matches);
        return matches;
    }

    private void addIfMatch(List<Match> matches, Item lost, Item found) {

        if (lost == null || found == null
                || lost.getId() == null || found.getId() == null
                || lost.getId().equals(found.getId())) {
            return;
        }

        // A student cannot be matched with their own report.

        if (lost.getReporter() != null && found.getReporter() != null
                && lost.getReporter().getId() != null
                && lost.getReporter().getId()
                        .equals(found.getReporter().getId())) {
            return;
        }

        int score = score(lost, found);

        if (score >= MIN_SCORE) {
            matches.add(new Match(lost, found, score));
        }
    }

    private void sortBestFirst(List<Match> matches) {
        matches.sort(Comparator.comparingInt(Match::getScore).reversed());
    }

    // Returns a score from 0 to 100.

    public int score(Item lost, Item found) {

        Set<String> lostName = words(lost.getItemName());
        Set<String> foundName = words(found.getItemName());

        Set<String> lostText = words(
                text(lost.getItemName()) + " "
                        + text(lost.getDescription()) + " "
                        + text(lost.getAdditionalInfo()));

        Set<String> foundText = words(
                text(found.getItemName()) + " "
                        + text(found.getDescription()) + " "
                        + text(found.getAdditionalInfo()));

        double nameSimilarity = similarity(lostName, foundName);
        double textSimilarity = similarity(lostText, foundText);

        // They must share at least one word.

        if (nameSimilarity == 0 && textSimilarity == 0) {
            return 0;
        }

        // Category points: 40 when the categories are the same, otherwise 0.

        int total = sameText(lost.getCategory(), found.getCategory()) ? 40 : 0;

        total += (int) Math.round(nameSimilarity * 30);
        total += (int) Math.round(textSimilarity * 15);
        total += locationScore(lost.getLocation(), found.getLocation());
        total += dateScore(lost, found);

        return Math.min(100, total);
    }

    private int locationScore(String first, String second) {

        String a = text(first).trim().toLowerCase();
        String b = text(second).trim().toLowerCase();

        if (a.isEmpty() || b.isEmpty()) {
            return 0;
        }

        if (a.equals(b)) {
            return 10;
        }

        if (a.contains(b) || b.contains(a)) {
            return 5;
        }

        return 0;
    }

    private int dateScore(Item lost, Item found) {

        if (lost.getItemDate() == null || found.getItemDate() == null) {
            return 0;
        }

        long days = Math.abs(ChronoUnit.DAYS.between(
                lost.getItemDate(), found.getItemDate()));

        if (days <= 3) {
            return 5;
        }

        if (days <= 14) {
            return 3;
        }

        if (days <= 30) {
            return 1;
        }

        return 0;
    }

    // Dice coefficient: 0 (nothing in common) to 1 (identical word sets).

    private double similarity(Set<String> first, Set<String> second) {

        if (first.isEmpty() || second.isEmpty()) {
            return 0;
        }

        Set<String> common = new HashSet<>(first);
        common.retainAll(second);

        return (2.0 * common.size()) / (first.size() + second.size());
    }

    private Set<String> words(String value) {

        Set<String> result = new HashSet<>();

        for (String word : text(value).toLowerCase()
                .split("[^\\p{L}\\p{N}]+")) {

            if (word.length() >= 3 && !STOP_WORDS.contains(word)) {
                result.add(word);
            }
        }

        return result;
    }

    private boolean sameText(String first, String second) {
        return first != null && second != null
                && first.trim().equalsIgnoreCase(second.trim());
    }

    private String text(String value) {
        return value == null ? "" : value;
    }
}
