<?php
/**
 * Plugin Name:       Post Reading Time & View Counter
 * Description:       Adds reading time estimate and view counter to posts. Demonstrates actions, filters, postmeta, and options.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      8.1
 * Author:            Arman
 * Text Domain:       prtvc
 */

if (!defined('ABSPATH')) {
    exit;
}
// print_r(__FILE__);
// print_r(plugin_dir_path(__FILE__));
// print_r(plugin_dir_url(__FILE__));
define('PRTVC_VERSION', '1.0.0');
define('PRTVC_DIR', plugin_dir_path(__FILE__));
define('PRTVC_URL', plugin_dir_url(__FILE__));

function prtvc_get_default_options() {
    return [
        'words_per_minute'  => 200,
        'show_reading_time' => true,
        'show_view_count'   => true,
    ];
}

add_action('admin_init', 'prtvc_register_settings');
function prtvc_register_settings() {
    register_setting('prtvc_options', 'prtvc_settings', [
        'sanitize_callback' => 'prtvc_sanitize_settings',
        'default' => prtvc_get_default_options(),
    ]);

    add_settings_section('prtvc_main', 'Main Settings', '__return_false', 'prtvc');
    add_settings_field('words_per_minute', 'Words per minute', 'prtvc_field_words_per_minute', 'prtvc', 'prtvc_main');
    add_settings_field('show_reading_time', 'Show reading time', 'prtvc_field_show_reading_time', 'prtvc', 'prtvc_main');
    add_settings_field('show_view_count', 'Show view count', 'prtvc_field_show_view_count', 'prtvc', 'prtvc_main');
}

function prtvc_field_words_per_minute() {
    $options = get_option('prtvc_settings', prtvc_get_default_options());
    echo '<input type="number" name="prtvc_settings[words_per_minute]" value="' . esc_attr($options['words_per_minute']) . '" min="50" />';
}

function prtvc_field_show_reading_time() {
    $options = get_option('prtvc_settings', prtvc_get_default_options());
    $checked = $options['show_reading_time'] ? 'checked' : '';
    echo '<input type="checkbox" name="prtvc_settings[show_reading_time]" value="1" ' . $checked . ' />';
}

function prtvc_field_show_view_count() {
    $options = get_option('prtvc_settings', prtvc_get_default_options());
    $checked = $options['show_view_count'] ? 'checked' : '';
    echo '<input type="checkbox" name="prtvc_settings[show_view_count]" value="1" ' . $checked . ' />';
}

function prtvc_sanitize_settings($input) {
    $sanitized = [];
    $sanitized['words_per_minute'] = max(50, absint($input['words_per_minute'] ?? 200));
    $sanitized['show_reading_time'] = !empty($input['show_reading_time']);
    $sanitized['show_view_count'] = !empty($input['show_view_count']);
    return $sanitized;
}

add_action('admin_menu', 'prtvc_add_admin_page');
function prtvc_add_admin_page() {
    add_options_page(
        'Reading Time & Views',
        'Reading Time & Views',
        'manage_options',
        'prtvc',
        'prtvc_options_page'
    );
}

function prtvc_options_page() {
    ?>
    <div class="wrap">
        <h1><?php echo("Post Reading Time & View Counter Settings") ?></h1>
        <form method="post" action="options.php">
            <?php
            settings_fields('prtvc_options');
            do_settings_sections('prtvc');
            submit_button();
            ?>
        </form>
    </div>
    <?php
}

add_action('template_redirect', 'prtvc_count_view');
function prtvc_count_view() {
    if (!is_singular('post') || !is_main_query()) {
        return;
    }

    $post_id = get_the_ID();
    $views = (int) get_post_meta($post_id, '_prtvc_views', true);
    update_post_meta($post_id, '_prtvc_views', $views + 1);
}

function prtvc_calculate_reading_time($post_id) {
    $options    = get_option('prtvc_settings', prtvc_get_default_options());
    $content    = get_post_field('post_content', $post_id);
    $word_count = str_word_count(strip_tags($content));
    $minutes    = ceil($word_count / $options['words_per_minute']);
    return $minutes;
}

add_filter('the_content', 'prtvc_add_to_content');
function prtvc_add_to_content($content) {
    if (!is_singular('post') || !is_main_query()) {
        return $content;
    }

    $options = get_option('prtvc_settings', prtvc_get_default_options());
    $post_id = get_the_ID();

    $output = '<div class="prtvc-meta" style="font-size:0.9em; color:#666; margin:1em 0;">';

    if ($options['show_reading_time']) {
        $minutes = prtvc_calculate_reading_time($post_id);
        $output .= '<span>Estimated reading time: ' . $minutes . ' min</span><br>';
    }

    if ($options['show_view_count']) {
        $views = (int) get_post_meta($post_id, '_prtvc_views', true);
        $output .= '<span>Views: ' . number_format($views) . '</span>';
    }

    $output .= '</div>';

    return $output . $content; 
}

add_shortcode('prtvc_views', 'prtvc_views_shortcode');
function prtvc_views_shortcode() {
    if (!is_singular('post')) {
        return '';
    }
    $views = (int) get_post_meta(get_the_ID(), '_prtvc_views', true);
    return number_format($views);
}

// Highlighted section comments

function prtvc_get_highlights($post_id) {
    $highlights = get_post_meta($post_id, '_prtvc_highlights', true);
    return $highlights ? json_decode($highlights, true) : [];
}



add_action('wp_ajax_nopriv_prtvc_save_highlight', 'prtvc_ajax_save_highlight');
add_action('wp_ajax_prtvc_save_highlight', 'prtvc_ajax_save_highlight');

function prtvc_ajax_save_highlight() {
    check_ajax_referer('prtvc_highlight_nonce', 'nonce');

    $post_id = isset($_POST['post_id']) ? absint($_POST['post_id']) : 0;
    $start   = isset($_POST['start'])   ? absint($_POST['start'])   : 0;
    $end     = isset($_POST['end'])     ? absint($_POST['end'])     : 0;
    $text    = isset($_POST['text'])    ? sanitize_text_field($_POST['text']) : '';
    $comment = isset($_POST['comment']) ? sanitize_textarea_field($_POST['comment']) : '';

    if (!$post_id || $end <= $start || empty($text)) {
        wp_send_json_error(['message' => 'Invalid data']);
    }

    $highlights = prtvc_get_highlights($post_id);

    $new_highlight = [
        'id'      => 'hl_' . time() . '_' . wp_rand(10000, 99999),
        'text'    => $text,
        'comment' => $comment,
        'start'   => $start,
        'end'     => $end,
        'created' => gmdate('c'),
        'ip_hash' => hash('sha256', $_SERVER['REMOTE_ADDR'] . 'prtvc_salt_2025')
    ];

    $highlights[] = $new_highlight;

    update_post_meta($post_id, '_prtvc_highlights', wp_json_encode($highlights));

    wp_send_json_success([
        'highlight' => $new_highlight,
        'total'     => count($highlights)
    ]);
}

add_action('wp_enqueue_scripts', 'prtvc_enqueue_highlight_js');

function prtvc_enqueue_highlight_js() {
    if (!is_singular('post')) {
        return;
    }

    wp_enqueue_script('prtvc-highlight', plugin_dir_url(__FILE__) . 'assets/js/highlight.js', [], '1.0', true);
    wp_enqueue_style('prtvc-highlight', plugin_dir_url(__FILE__) . 'assets/css/highlight.css', [], '1.0');

    wp_localize_script('prtvc-highlight', 'prtvcAjax', [
        'ajaxurl' => admin_url('admin-ajax.php'),
        'nonce'   => wp_create_nonce('prtvc_highlight_nonce')
    ]);

    global $post;
    if ($post && is_singular('post')) {
        
        
        $highlights = prtvc_get_highlights($post->ID);

        wp_localize_script('prtvc-highlight', 'prtvcPost', [
            'id'         => $post->ID,
            'highlights' => $highlights ?: []     
        ]);
    }
}