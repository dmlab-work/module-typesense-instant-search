<?php
/**
 * Copyright © DMLab. All rights reserved.
 * Licensed under the Open Software License version 3.0 (OSL-3.0). See LICENSE.
 */
declare(strict_types=1);

namespace DmLab\TypesenseInstantSearch\Observer;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Component\ComponentRegistrar;
use Magento\Framework\Component\ComponentRegistrarInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;

/**
 * Adds this module to `app/etc/hyva-themes.json` (`hyva:config:generate`) so Hyvä theme builds scan its templates.
 */
class RegisterModuleForHyvaConfig implements ObserverInterface
{
    private const MODULE = 'DmLab_TypesenseInstantSearch';

    /**
     * @param ComponentRegistrarInterface $componentRegistrar
     * @param DirectoryList $directoryList
     */
    public function __construct(
        private readonly ComponentRegistrarInterface $componentRegistrar,
        private readonly DirectoryList $directoryList
    ) {
    }

    /**
     * @inheritDoc
     */
    public function execute(Observer $observer): void
    {
        $config = $observer->getEvent()->getData('config');
        $path = $this->componentRegistrar->getPath(ComponentRegistrar::MODULE, self::MODULE);
        if (!$config instanceof DataObject || $path === null || $path === '') {
            return;
        }

        $extensions = $config->getData('extensions');
        $extensions = is_array($extensions) ? $extensions : [];
        $extensions[] = ['src' => $this->relativeToRoot($path)];
        $config->setData('extensions', $extensions);
    }

    /**
     * Module path relative to the Magento root, or absolute when it lives outside it.
     *
     * @param string $path
     * @return string
     */
    private function relativeToRoot(string $path): string
    {
        $root = rtrim($this->directoryList->getRoot(), '/') . '/';

        return str_starts_with($path, $root) ? substr($path, strlen($root)) : $path;
    }
}
