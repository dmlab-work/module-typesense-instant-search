<?php
/**
 * Copyright © DMLab. All rights reserved.
 * Licensed under the Open Software License version 3.0 (OSL-3.0). See LICENSE.
 */
declare(strict_types=1);

namespace DmLab\TypesenseInstantSearch\Test\Unit\Observer;

use DmLab\TypesenseInstantSearch\Observer\RegisterModuleForHyvaConfig;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Component\ComponentRegistrar;
use Magento\Framework\Component\ComponentRegistrarInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Event;
use Magento\Framework\Event\Observer;
use PHPUnit\Framework\Attributes\AllowMockObjectsWithoutExpectations;
use PHPUnit\Framework\TestCase;

#[AllowMockObjectsWithoutExpectations]
class RegisterModuleForHyvaConfigTest extends TestCase
{
    private const ROOT = '/var/www/html';

    private function register(string $modulePath, DataObject $config): DataObject
    {
        $registrar = $this->createMock(ComponentRegistrarInterface::class);
        $registrar->method('getPath')
            ->with(ComponentRegistrar::MODULE, 'DmLab_TypesenseInstantSearch')
            ->willReturn($modulePath);
        $directoryList = $this->createMock(DirectoryList::class);
        $directoryList->method('getRoot')->willReturn(self::ROOT);

        (new RegisterModuleForHyvaConfig($registrar, $directoryList))
            ->execute(new Observer(['event' => new Event(['config' => $config])]));

        return $config;
    }

    public function testAppendsToExistingExtensions(): void
    {
        $config = new DataObject(['extensions' => [['src' => 'vendor/acme/module/src']]]);

        self::assertSame(
            [['src' => 'vendor/acme/module/src'], ['src' => 'vendor/dmlab/module-typesense-instant-search']],
            $this->register(self::ROOT . '/vendor/dmlab/module-typesense-instant-search', $config)
                ->getData('extensions')
        );
    }

    public function testCreatesTheListWhenAbsent(): void
    {
        self::assertSame(
            [['src' => 'app/code/DmLab/TypesenseInstantSearch']],
            $this->register(self::ROOT . '/app/code/DmLab/TypesenseInstantSearch', new DataObject())
                ->getData('extensions')
        );
    }

    public function testPathOutsideTheRootStaysAbsolute(): void
    {
        self::assertSame(
            [['src' => '/opt/modules/module-typesense-instant-search']],
            $this->register('/opt/modules/module-typesense-instant-search', new DataObject())->getData('extensions')
        );
    }

    public function testSiblingDirectorySharingTheRootPrefixStaysAbsolute(): void
    {
        self::assertSame(
            [['src' => '/var/www/html-modules/instant-search']],
            $this->register('/var/www/html-modules/instant-search', new DataObject())->getData('extensions')
        );
    }

    public function testUnresolvedModulePathLeavesTheConfigUntouched(): void
    {
        $config = new DataObject(['extensions' => [['src' => 'vendor/acme/module/src']]]);

        self::assertSame(
            [['src' => 'vendor/acme/module/src']],
            $this->register('', $config)->getData('extensions')
        );
    }
}
