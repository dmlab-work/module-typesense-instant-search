<?php
/**
 * Copyright © DMLab. All rights reserved.
 * Licensed under the Open Software License version 3.0 (OSL-3.0). See LICENSE.
 */
declare(strict_types=1);

namespace DmLab\TypesenseInstantSearch\Test\Unit\View;

use DmLab\TypesenseInstantSearch\ViewModel\InstantSearchConfig;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Search\ViewModel\ConfigProvider as SearchConfigProvider;
use PHPUnit\Framework\TestCase;
use SimpleXMLElement;

/**
 * Static assertions on the Hyvä storefront wiring (`hyva_*` handles apply only on Hyvä store views).
 */
class HyvaWidgetWiringTest extends TestCase
{
    private const LAYOUT = '/view/frontend/layout/hyva_default.xml';

    private const TEMPLATES = '/view/frontend/templates/hyva';

    private const FORM = '/view/frontend/templates/hyva/search-form.phtml';

    /** Classes present in the prebuilt Hyvä default theme CSS (plan Context) plus the stock search-form classes. */
    private const CLASS_ALLOWLIST = [
        'absolute', 'relative', 'z-10', 'z-20', 'z-30', 'top-full', 'left-0', 'right-0', 'w-full', 'bg-white',
        'shadow', 'shadow-md', 'shadow-lg', 'border', 'border-t', 'border-gray-300', 'mt-1', 'flex', 'flex-col',
        'items-center', 'justify-between', 'gap-1', 'gap-2', 'p-2', 'px-3', 'py-2', 'hover:bg-gray-100',
        'bg-gray-100', 'w-10', 'h-10', 'object-contain', 'text-sm', 'text-black', 'text-gray-500', 'text-gray-600',
        'text-gray-800', 'ml-auto', 'truncate', 'sr-only', 'overflow-auto', 'overflow-y-auto', 'rounded',
        'rounded-md', 'font-semibold', 'shrink-0', 'grow', 'text-left', 'cursor-pointer', 'even:bg-gray-50',
        'block', 'hidden', 'container', 'form-input', 'btn-primary', 'rounded-s-none',
        'mx-auto', 'form', 'minisearch', 'input-group', 'btn', 'p-2.5', 'top-1/2', 'right-8', '-translate-y-1/2',
        'lg:flex', 'px-1', 'font-sans',
    ];

    private const ALPINE_EXPRESSION = '/^[A-Za-z_$][\\w$.]*$/';

    private static function moduleRoot(): string
    {
        return dirname(__DIR__, 3);
    }

    private static function layout(): SimpleXMLElement
    {
        $xml = simplexml_load_file(self::moduleRoot() . self::LAYOUT);
        self::assertNotFalse($xml);

        return $xml;
    }

    public function testHeadRemovesTheLumaCss(): void
    {
        $remove = self::layout()->xpath('/page/head/remove');

        self::assertCount(1, $remove);
        self::assertSame('DmLab_TypesenseInstantSearch::css/instant-search.css', (string)$remove[0]['src']);
        self::assertCount(0, self::layout()->xpath('/page/head/*[not(self::remove)]'));
    }

    public function testHeaderSearchGetsTheModuleTemplate(): void
    {
        $ref = self::layout()->xpath('/page/body/referenceBlock');

        self::assertCount(1, $ref);
        self::assertSame('header-search', (string)$ref[0]['name']);
        self::assertSame('DmLab_TypesenseInstantSearch::hyva/search-form.phtml', (string)$ref[0]['template']);
    }

    public function testHeaderSearchGetsTheViewModelArgument(): void
    {
        $args = self::layout()->xpath('/page/body/referenceBlock[@name="header-search"]/arguments/argument');
        $actual = [];
        foreach ($args as $arg) {
            self::assertSame('object', (string)$arg->attributes('xsi', true)['type']);
            $actual[(string)$arg['name']] = trim((string)$arg);
        }

        self::assertSame(
            ['view_model' => InstantSearchConfig::class, 'search_config' => SearchConfigProvider::class],
            $actual
        );
        // Magento's layout object interpreter rejects anything else.
        self::assertTrue(is_subclass_of(InstantSearchConfig::class, ArgumentInterface::class));
        self::assertTrue(is_subclass_of(SearchConfigProvider::class, ArgumentInterface::class));
    }

    public function testHeaderSearchDeclaresNativeAndScriptChildren(): void
    {
        $blocks = self::layout()->xpath('/page/body/referenceBlock[@name="header-search"]/block');
        $actual = [];
        foreach ($blocks as $block) {
            $actual[(string)$block['name']] = [
                'as' => (string)$block['as'],
                'template' => (string)$block['template'],
                'class' => (string)$block['class'],
            ];
        }

        self::assertSame(
            [
                'dmlab.typesense.instant_search.hyva.native' => [
                    'as' => 'native',
                    'template' => 'Magento_Theme::html/header/search-form.phtml',
                    'class' => 'Magento\\Framework\\View\\Element\\Template',
                ],
                'dmlab.typesense.instant_search.hyva.js' => [
                    'as' => 'script',
                    'template' => 'DmLab_TypesenseInstantSearch::hyva/js/instant-search.phtml',
                    'class' => 'Magento\\Framework\\View\\Element\\Template',
                ],
            ],
            $actual
        );
    }

    public function testLayoutTargetsNothingElse(): void
    {
        $xml = self::layout();

        self::assertCount(1, $xml->xpath('//referenceBlock'));
        self::assertCount(0, $xml->xpath('//referenceContainer'));
        self::assertCount(1, $xml->xpath('//remove'));
        self::assertCount(0, $xml->xpath('//move'));
        self::assertCount(2, $xml->xpath('//block'));
        self::assertCount(0, $xml->xpath('/page/body/*[not(self::referenceBlock)]'));
    }

    public function testHyvaConfigEventRegistersTheTailwindObserver(): void
    {
        $xml = simplexml_load_file(self::moduleRoot() . '/etc/frontend/events.xml');
        self::assertNotFalse($xml);
        $observers = $xml->xpath('/config/event[@name="hyva_config_generate_before"]/observer');

        self::assertCount(1, $observers);
        self::assertSame('dmlab_typesense_instant_search_hyva_config', (string)$observers[0]['name']);
        self::assertSame(
            'DmLab\\TypesenseInstantSearch\\Observer\\RegisterModuleForHyvaConfig',
            (string)$observers[0]['instance']
        );
    }

    public function testTailwindSourcesPointAtTheHyvaTemplates(): void
    {
        self::assertStringContainsString(
            '@source "../templates/hyva";',
            self::read('/view/frontend/tailwind/module.css')
        );
        self::assertStringContainsString(
            "content: ['../templates/hyva/**/*.phtml']",
            self::read('/view/frontend/tailwind/tailwind.config.js')
        );
    }

    public function testLumaLayoutStillShipsTheCssAndConfigBlock(): void
    {
        $xml = simplexml_load_file(self::moduleRoot() . '/view/frontend/layout/default.xml');
        self::assertNotFalse($xml);

        $css = '/page/head/css[@src="DmLab_TypesenseInstantSearch::css/instant-search.css"]';
        self::assertCount(1, $xml->xpath($css));
        self::assertCount(1, $xml->xpath('//block[@name="dmlab.typesense.instant_search.config"]'));
        self::assertCount(0, $xml->xpath('//referenceBlock'));
    }

    public function testInactiveViewModelRendersTheNativeFormBeforeAnyMarkup(): void
    {
        $source = self::read(self::FORM);
        $native = strpos($source, "echo /* @noEscape */ \$block->getChildHtml('native');");
        $firstClose = strpos($source, '?>');

        self::assertNotFalse($native);
        self::assertNotFalse($firstClose);
        self::assertLessThan($firstClose, $native);
        self::assertMatchesRegularExpression(
            "/if \\(!\\\$viewModel->isActive\\(\\)\\) \\{\\s*echo [^;]+getChildHtml\\('native'\\);\\s*return;\\s*\\}/",
            substr($source, 0, $firstClose)
        );
        self::assertStringNotContainsString('<div', substr($source, 0, $firstClose));
    }

    public function testScriptChildRendersAfterTheRootElement(): void
    {
        $source = self::read(self::FORM);
        $script = strpos($source, "\$block->getChildHtml('script')");

        self::assertNotFalse($script);
        self::assertGreaterThan(strrpos($source, '</div>'), $script);
    }

    public function testEveryClassTokenIsInTheAllowlist(): void
    {
        $tokens = [];
        foreach (self::templateMarkup() as $markup) {
            preg_match_all('/(?<![\w:-])class="([^"]*)"/', $markup, $matches);
            foreach ($matches[1] as $value) {
                array_push($tokens, ...preg_split('/\s+/', trim($value), -1, PREG_SPLIT_NO_EMPTY));
            }
        }

        self::assertContains('top-full', $tokens);
        self::assertSame([], array_values(array_diff(array_unique($tokens), self::CLASS_ALLOWLIST)));
    }

    public function testAlpineExpressionsAreCspSafe(): void
    {
        $checked = 0;
        foreach (self::templateMarkup() as $file => $markup) {
            foreach (self::attributes($markup) as [$name, $value]) {
                if (!preg_match('/^(x-|@|:)/', $name)) {
                    continue;
                }
                $checked++;
                if ($name === 'x-for') {
                    self::assertSame('item in items', $value, $file);
                    continue;
                }
                if ($name === 'x-cloak') {
                    self::assertNull($value, $file);
                    continue;
                }
                self::assertNotNull($value, "$file: $name");
                self::assertMatchesRegularExpression(self::ALPINE_EXPRESSION, $value, "$file: $name");
            }
        }

        self::assertGreaterThan(20, $checked);
    }

    public function testNoUnsafeAttributes(): void
    {
        foreach (self::templateMarkup() as $file => $markup) {
            foreach (self::attributes($markup) as [$name]) {
                self::assertNotSame('x-model', $name, $file);
                self::assertNotSame('x-html', $name, $file);
                self::assertDoesNotMatchRegularExpression('/^on/i', $name, $file);
            }
        }
        foreach (self::templateFiles() as $file) {
            self::assertStringNotContainsStringIgnoringCase('javascript:', self::read($file), $file);
        }
    }

    public function testFormMarkupCarriesTheComponentAndStockIds(): void
    {
        $markup = self::templateMarkup()[self::FORM];

        self::assertSame(1, substr_count($markup, 'x-data="dmlabTypesenseInstantSearch"'));
        self::assertSame(1, substr_count($markup, 'x-data='));
        foreach (['search', 'search_mini_form', 'dmlab-qs-listbox'] as $id) {
            self::assertSame(1, substr_count($markup, 'id="' . $id . '"'), $id);
        }
        foreach (['data-min-search-length', 'data-label-suggestions', 'data-label-count', 'data-label-none',
            'data-label-min-length'] as $attribute) {
            self::assertStringContainsString($attribute . '="', $markup);
        }
    }

    /**
     * @return list<string> module-relative paths of every Hyvä template
     */
    private static function templateFiles(): array
    {
        $files = [];
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator(self::moduleRoot() . self::TEMPLATES, \FilesystemIterator::SKIP_DOTS)
        );
        foreach ($iterator as $file) {
            if ($file->getExtension() === 'phtml') {
                $files[] = substr($file->getPathname(), strlen(self::moduleRoot()));
            }
        }
        sort($files);
        self::assertContains(self::FORM, $files);

        return $files;
    }

    /**
     * Template HTML with PHP blocks and inline script bodies removed.
     *
     * @return array<string, string>
     */
    private static function templateMarkup(): array
    {
        $markup = [];
        foreach (self::templateFiles() as $file) {
            $html = (string)preg_replace('/<\?(?:php|=).*?\?>/s', 'PHP', self::read($file));
            $markup[$file] = (string)preg_replace('/<script\b[^>]*>.*?<\/script>/s', '<script></script>', $html);
        }

        return $markup;
    }

    /**
     * @return list<array{0: string, 1: string|null}>
     */
    private static function attributes(string $markup): array
    {
        $attributes = [];
        preg_match_all('/<[a-zA-Z][\w-]*((?:\s+[^\s=>\/]+(?:="[^"]*")?)*)\s*\/?>/', $markup, $tags);
        foreach ($tags[1] as $tag) {
            preg_match_all('/\s+([^\s=>\/]+)(?:="([^"]*)")?/', $tag, $pairs, PREG_SET_ORDER);
            foreach ($pairs as $pair) {
                $attributes[] = [$pair[1], $pair[2] ?? null];
            }
        }

        return $attributes;
    }

    private static function read(string $file): string
    {
        $source = file_get_contents(self::moduleRoot() . $file);
        self::assertNotFalse($source);

        return $source;
    }
}
