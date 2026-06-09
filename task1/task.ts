import { readdir } from "fs/promises";
import path from "path";

type FolderInfo = {
  folderPath: string;
  jsFilesCount: number;
};

const JS_EXT = ".js";

//главная функция обхода папок
async function findJsLeafFolders(rootFolders: string[]): Promise<FolderInfo[]> {
  const result: FolderInfo[] = [];

  for (const rootFolder of rootFolders) {
    const folders = await walkFolder(rootFolder);
    result.push(...folders);
  }

  return result;
}

//обход одной папки
async function walkFolder(folderPath: string): Promise<FolderInfo[]> {
  const entries = await readdir(folderPath, { withFileTypes: true });

  const subFolders = entries.filter((entry) => entry.isDirectory());

  
  if (subFolders.length > 0) { //если текущая папка не конечная, идём глубже
    const result: FolderInfo[] = [];

    for (const subFolder of subFolders) {
      const subFolderPath = path.join(folderPath, subFolder.name);
      const folders = await walkFolder(subFolderPath);

      result.push(...folders);
    }

    return result;
  }

  //если папка конечная, считаем в ней .js файлы
  const jsFilesCount = entries.filter((entry) => {
    return (
      entry.isFile() &&
      path.extname(entry.name).toLowerCase() === JS_EXT
    );
  }).length;

  
  if (jsFilesCount === 0) {//если .js файлов нет, такую папку не берём
    return [];
  }

  return [
    {
      folderPath,
      jsFilesCount,
    },
  ];
}

//деление массива подпапок на n массивов
function splitIntoGroups(folders: FolderInfo[], n: number): FolderInfo[][] {
  const groups: FolderInfo[][] = Array.from({ length: n }, () => []); //создаём массив с n пустыми массивами

  const totalJsFiles = folders.reduce((sum, folder) => {
    return sum + folder.jsFilesCount;
  }, 0);

  let currentIndex = 0; //индекс текущей папки
  let remainingSum = totalJsFiles; //осталось файлов

  for (let groupIndex = 0; groupIndex < n; groupIndex++) { //идём по массивам
    const groupsLeft = n - groupIndex; //сколько массивов осталось заполнить

    if (currentIndex >= folders.length) { //если папок не осталось завершаем
      break;
    }

    if (groupsLeft === 1) { //если остался 1 массив, кладём туда все оставшиеся папки
      groups[groupIndex] = folders.slice(currentIndex);
      break;
    }

    const targetSum = remainingSum / groupsLeft; //примерное кол-во файлов для текущего массива
    let currentGroupSum = 0; //кол-во файлов в текущем массиве
    const currentGroup = groups[groupIndex]!; //текущий массив

    while (currentIndex < folders.length) {
      const folder = folders[currentIndex]!;
      /*
      если добавление следующей папки не приблизит кол-во файлов к нужному 
      для текущего массива, то переходим к следующему массиву
      */
      if (currentGroup.length > 0) { 
        const diffBefore = Math.abs(currentGroupSum - targetSum);
        const diffAfter = Math.abs(
          currentGroupSum + folder.jsFilesCount - targetSum
        );

        if (diffBefore <= diffAfter) {
          break;
        }
      }

      currentGroup.push(folder);

      //увеличиваем кол-во файлов в текущем массиве после добавления папки
      currentGroupSum += folder.jsFilesCount; 
      currentIndex++;

      /*если кол-во оставшихся папок не больше оставшихся пустых массивов,
      то останваливаем заполнение текущего массива, чтобы точно хватило папок для оставшихся
      пустых массивов
      */  
      const foldersLeft = folders.length - currentIndex;
      const groupsLeftAfterCurrent = groupsLeft - 1;

      if (foldersLeft <= groupsLeftAfterCurrent) {
        break;
      }
    }

    remainingSum -= currentGroupSum; //осталось файлов после заполнения текущего массива
  }

  return groups;
}

async function level2(rootFolders: string[]): Promise<FolderInfo[]> {
  return findJsLeafFolders(rootFolders);
}

async function level3(
  rootFolders: string[],
  n: number
): Promise<FolderInfo[][]> {
  const folders = await findJsLeafFolders(rootFolders);

  return splitIntoGroups(folders, n);
}

async function main() {
  const rootFolders = ["A", "B"];
  const N = 2;

  console.log("Задача 1 и 2:");
  const result1 = await level2(rootFolders);
  console.log(result1);

  console.log("Задача 3:");
  const result2 = await level3(rootFolders, N);
  console.log(result2);
}

main();
